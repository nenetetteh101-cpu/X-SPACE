import type { Role } from "@/lib/core/rbac";
import {
  nextVerificationState,
  parseGhanaCard,
  validateGhanaCardSubmission,
} from "@/lib/core/verification";
import type { VerificationState } from "@/lib/core/workflows";
import type { Db } from "@/lib/server/db/client";
import {
  ensureLandlordCode,
  getLandlordVerification,
  saveLandlordVerification,
  type LandlordVerification,
} from "@/lib/server/db/verification-repo";

/** Field-level validation failures, surfaced to the form. */
export class VerificationValidationError extends Error {
  constructor(readonly fieldErrors: Record<string, string>) {
    super("Please fix the highlighted fields.");
    this.name = "VerificationValidationError";
  }
}

export interface VerificationActor {
  id: string;
  name: string;
  role: Role;
}

/**
 * Simulated Ghana Card check. A real deployment would call the NIA / a KYC
 * provider here; the state machine and persistence are already in place, so the
 * only change needed is replacing the auto-approval below with the provider
 * result. The card number is normalised and stored, never echoed back in full.
 */
export async function verifyGhanaCard(
  db: Db,
  actor: VerificationActor,
  input: { cardNumber: string; fullName: string },
  now: Date = new Date(),
): Promise<LandlordVerification> {
  if (actor.role !== "landlord") {
    throw new Error("Only landlord accounts can verify a Ghana Card.");
  }

  const fieldErrors = validateGhanaCardSubmission(input);
  if (Object.keys(fieldErrors).length > 0) {
    throw new VerificationValidationError(fieldErrors);
  }

  const cardNumber = parseGhanaCard(input.cardNumber)!;
  const current = await getLandlordVerification(db, actor.id);
  const from: VerificationState = current?.verificationState ?? "unverified";

  if (from === "verified") {
    return current!;
  }

  const submittedAt = now.toISOString();
  const verifiedAt = now.toISOString();

  if (from === "suspended") {
    const state = nextVerificationState(from, "verified");
    await saveLandlordVerification(db, {
      userId: actor.id,
      ghanaCardNumber: cardNumber,
      verificationState: state,
      verifiedAt,
    });
  } else {
    const pending = nextVerificationState(from, "pending");
    await saveLandlordVerification(db, {
      userId: actor.id,
      ghanaCardNumber: cardNumber,
      verificationState: pending,
      submittedAt,
    });

    // Simulated provider approval: in production this waits on the NIA.
    const verified = nextVerificationState(pending, "verified");
    await saveLandlordVerification(db, {
      userId: actor.id,
      ghanaCardNumber: cardNumber,
      verificationState: verified,
      verifiedAt,
    });
  }

  await ensureLandlordCode(db, actor.id, now.getUTCFullYear());
  return (await getLandlordVerification(db, actor.id))!;
}

/** True when the account may publish listings. */
export function canPostListings(verification: LandlordVerification | undefined): boolean {
  return verification?.verificationState === "verified";
}
