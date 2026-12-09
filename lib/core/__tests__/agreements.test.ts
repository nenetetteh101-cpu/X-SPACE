import { describe, expect, it } from "vitest";
import {
  approveAgreement,
  createAgreement,
  hashContent,
  requestAgreementChanges,
  resendAgreement,
  sendAgreement,
  signAgreement,
  verifyAgreementIntegrity,
  type Agreement,
} from "../agreements";

function approvedAgreement(): Agreement {
  const agreement = createAgreement({
    id: "agr-1",
    bookingId: "bk-1",
    content: {
      rent: 105_000,
      months: 12,
      parties: { landlord: "L", tenant: "T" },
      rules: ["no smoking", "no subletting"],
    },
  });
  return approveAgreement(sendAgreement(agreement));
}

describe("agreements", () => {
  it("hashes content deterministically regardless of key order", () => {
    expect(hashContent({ a: 1, b: 2 })).toBe(hashContent({ b: 2, a: 1 }));
    expect(hashContent({ a: 1 })).not.toBe(hashContent({ a: 2 }));
  });

  it("starts as a draft and can be sent/approved", () => {
    const draft = createAgreement({ id: "a", bookingId: "b", content: {} });
    expect(draft.state).toBe("draft");
    expect(sendAgreement(draft).state).toBe("sent");
    expect(approvedAgreement().state).toBe("approved");
  });

  it("supports a request-changes round trip", () => {
    const sent = sendAgreement(
      createAgreement({ id: "a", bookingId: "b", content: {} }),
    );
    const changed = requestAgreementChanges(sent);
    expect(changed.state).toBe("changes_requested");
    expect(resendAgreement(changed).state).toBe("sent");
  });

  it("finalizes only after both parties sign", () => {
    const approved = approvedAgreement();
    const first = signAgreement(approved, {
      party: "tenant",
      signerId: "tenant-1",
      evidence: "otp:123456",
      now: new Date("2026-01-01T10:00:00Z"),
    });
    expect(first.state).toBe("approved");
    expect(first.signatures).toHaveLength(1);

    const second = signAgreement(first, {
      party: "landlord",
      signerId: "landlord-1",
      evidence: "otp:654321",
      now: new Date("2026-01-01T10:05:00Z"),
    });
    expect(second.state).toBe("finalized");
    expect(second.signatures).toHaveLength(2);
    expect(verifyAgreementIntegrity(second)).toBe(true);
  });

  it("rejects duplicate signatures by the same party", () => {
    const signed = signAgreement(approvedAgreement(), {
      party: "tenant",
      signerId: "t",
      evidence: "otp:1",
    });
    expect(() =>
      signAgreement(signed, { party: "tenant", signerId: "t", evidence: "otp:2" }),
    ).toThrow(/already signed/);
  });

  it("cannot sign before approval", () => {
    const sent = sendAgreement(
      createAgreement({ id: "a", bookingId: "b", content: {} }),
    );
    expect(() =>
      signAgreement(sent, { party: "tenant", signerId: "t", evidence: "x" }),
    ).toThrow(/approved/);
  });

  it("detects tampering with the agreement content", () => {
    const approved = approvedAgreement();
    const tampered: Agreement = {
      ...approved,
      content: { ...approved.content, rent: 1 },
    };
    expect(verifyAgreementIntegrity(tampered)).toBe(false);
    expect(() =>
      signAgreement(tampered, { party: "tenant", signerId: "t", evidence: "x" }),
    ).toThrow(/tampered/);
  });
});
