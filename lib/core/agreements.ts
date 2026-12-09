import { createHash } from "node:crypto";
import { agreementMachine, type AgreementState } from "./workflows";

export type Party = "landlord" | "tenant";

/** Structured tenancy terms. Stored as plain JSON. */
export type AgreementContent = Record<string, unknown>;

export interface Signature {
  party: Party;
  signerId: string;
  signedAt: string;
  /** Reference to the signing evidence captured (OTP ref, device, IP hash…). */
  evidence: string;
  hash: string;
}

export interface Agreement {
  id: string;
  bookingId: string;
  state: AgreementState;
  content: AgreementContent;
  contentHash: string;
  signatures: Signature[];
}

/** Deterministic JSON so hashing is stable regardless of key order. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value === undefined ? null : value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalize(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((key) => obj[key] !== undefined)
    .sort();
  const entries = keys.map(
    (key) => `${JSON.stringify(key)}:${canonicalize(obj[key])}`,
  );
  return `{${entries.join(",")}}`;
}

export function hashContent(content: AgreementContent): string {
  return createHash("sha256").update(canonicalize(content)).digest("hex");
}

function signatureHash(
  contentHash: string,
  party: Party,
  signerId: string,
  signedAt: string,
): string {
  return createHash("sha256")
    .update(`${contentHash}:${party}:${signerId}:${signedAt}`)
    .digest("hex");
}

export function createAgreement(params: {
  id: string;
  bookingId: string;
  content: AgreementContent;
}): Agreement {
  return {
    id: params.id,
    bookingId: params.bookingId,
    state: "draft",
    content: params.content,
    contentHash: hashContent(params.content),
    signatures: [],
  };
}

function move(agreement: Agreement, to: AgreementState): Agreement {
  return { ...agreement, state: agreementMachine.transition(agreement.state, to) };
}

export function sendAgreement(agreement: Agreement): Agreement {
  return move(agreement, "sent");
}

export function requestAgreementChanges(agreement: Agreement): Agreement {
  return move(agreement, "changes_requested");
}

export function resendAgreement(agreement: Agreement): Agreement {
  return move(agreement, "sent");
}

export function approveAgreement(agreement: Agreement): Agreement {
  return move(agreement, "approved");
}

/**
 * Record a party's signature. Requires the agreement to be approved.
 * The agreement finalizes only once both landlord and tenant have signed.
 */
export function signAgreement(
  agreement: Agreement,
  params: {
    party: Party;
    signerId: string;
    evidence: string;
    now?: Date;
  },
): Agreement {
  if (agreement.state !== "approved") {
    throw new Error("agreement must be approved before signing");
  }
  if (hashContent(agreement.content) !== agreement.contentHash) {
    throw new Error("agreement content has been tampered with");
  }
  if (agreement.signatures.some((sig) => sig.party === params.party)) {
    throw new Error(`${params.party} has already signed`);
  }

  const signedAt = (params.now ?? new Date()).toISOString();
  const signature: Signature = {
    party: params.party,
    signerId: params.signerId,
    signedAt,
    evidence: params.evidence,
    hash: signatureHash(
      agreement.contentHash,
      params.party,
      params.signerId,
      signedAt,
    ),
  };

  const signatures = [...agreement.signatures, signature];
  const bothSigned = (["landlord", "tenant"] as Party[]).every((party) =>
    signatures.some((sig) => sig.party === party),
  );

  let state: AgreementState = agreement.state;
  if (bothSigned) {
    state = agreementMachine.transition(state, "signed");
    state = agreementMachine.transition(state, "finalized");
  }

  return { ...agreement, signatures, state };
}

/** Recomputes content + signature hashes to detect tampering. */
export function verifyAgreementIntegrity(agreement: Agreement): boolean {
  if (hashContent(agreement.content) !== agreement.contentHash) {
    return false;
  }
  return agreement.signatures.every((sig) => {
    const expected = signatureHash(
      agreement.contentHash,
      sig.party,
      sig.signerId,
      sig.signedAt,
    );
    return expected === sig.hash;
  });
}
