import { describe, expect, it } from "vitest";
import {
  isValidGhanaCard,
  maskGhanaCard,
  nextVerificationState,
  normalizeGhanaCard,
  parseGhanaCard,
  validateGhanaCardSubmission,
  verificationLabel,
} from "../verification";

describe("Ghana Card verification", () => {
  it("normalises and parses the card number", () => {
    expect(normalizeGhanaCard(" gha-123456789-0 ")).toBe("GHA-123456789-0");
    expect(parseGhanaCard("GHA-123456789-0")).toBe("GHA-123456789-0");
    expect(parseGhanaCard("gha 123456789 0")).toBe("GHA-123456789-0");
    expect(parseGhanaCard("GHA1234567890")).toBe("GHA-123456789-0");
  });

  it("rejects malformed numbers", () => {
    expect(parseGhanaCard("GHA-12345678-0")).toBeNull();
    expect(parseGhanaCard("GHA-12345678999-0")).toBeNull();
    expect(isValidGhanaCard("1234567890")).toBe(false);
    expect(isValidGhanaCard("")).toBe(false);
  });

  it("masks all but the last four digits", () => {
    expect(maskGhanaCard("GHA-123456789-0")).toBe("GHA-•••••6789-0");
    expect(maskGhanaCard(null)).toBe("Not on file");
    expect(maskGhanaCard("nonsense")).toBe("Not on file");
  });

  it("validates the submitted form", () => {
    expect(
      validateGhanaCardSubmission({
        cardNumber: "GHA-123456789-0",
        fullName: "Ama Mensah",
      }),
    ).toEqual({});

    const errors = validateGhanaCardSubmission({
      cardNumber: "bad",
      fullName: "Ama",
    });
    expect(errors.cardNumber).toBeTruthy();
    expect(errors.fullName).toBeTruthy();
  });

  it("uses the verification state machine", () => {
    expect(nextVerificationState("unverified", "pending")).toBe("pending");
    expect(nextVerificationState("pending", "verified")).toBe("verified");
    expect(nextVerificationState("rejected", "pending")).toBe("pending");
    expect(() => nextVerificationState("unverified", "verified")).toThrow(
      /illegal transition/,
    );
    expect(verificationLabel("verified")).toBe("Ghana Card verified");
  });
});
