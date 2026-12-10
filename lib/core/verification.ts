import { verificationMachine, type VerificationState } from "./workflows";

/**
 * Ghana Card (national ID) format used by the NIA: `GHA-XXXXXXXXX-X`, where the
 * first group is nine digits and the last is the check digit. Users may type it
 * with spaces, without dashes or in lowercase; we normalise before validating.
 */
const GHANA_CARD_RE = /^GHA-?(\d{9})-?(\d)$/;

export function normalizeGhanaCard(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, "");
}

/** Returns the canonical `GHA-123456789-0` form, or null when malformed. */
export function parseGhanaCard(input: string): string | null {
  const match = GHANA_CARD_RE.exec(normalizeGhanaCard(input));
  return match ? `GHA-${match[1]}-${match[2]}` : null;
}

export function isValidGhanaCard(input: string): boolean {
  return parseGhanaCard(input) !== null;
}

/** Masks all but the last four digits, e.g. `GHA-•••••6789-0`. */
export function maskGhanaCard(card: string | null | undefined): string {
  const parsed = card ? parseGhanaCard(card) : null;
  if (!parsed) return "Not on file";
  const digits = parsed.slice(4, 13);
  return `GHA-${"•".repeat(5)}${digits.slice(-4)}-${parsed.slice(-1)}`;
}

export interface GhanaCardSubmission {
  cardNumber: string;
  fullName: string;
}

export type VerificationFieldErrors = Record<string, string>;

/**
 * Validates what the landlord typed. We cannot call the NIA in this build, so a
 * well-formed card number plus the matching printed name is accepted (see
 * `lib/server/verification/service.ts` for the simulated provider step).
 */
export function validateGhanaCardSubmission(
  input: GhanaCardSubmission,
): VerificationFieldErrors {
  const errors: VerificationFieldErrors = {};

  if (!parseGhanaCard(input.cardNumber)) {
    errors.cardNumber =
      "Enter your Ghana Card number in the format GHA-123456789-0.";
  }

  const name = input.fullName.trim().replace(/\s+/g, " ");
  if (name.length < 3) {
    errors.fullName = "Enter the full name printed on your Ghana Card.";
  } else if (name.split(" ").length < 2) {
    errors.fullName = "Use your first and last name as printed on the card.";
  }

  return errors;
}

/** Applies the verification state machine; illegal jumps throw. */
export function nextVerificationState(
  from: VerificationState,
  to: VerificationState,
): VerificationState {
  return verificationMachine.transition(from, to);
}

const VERIFICATION_LABELS: Record<VerificationState, string> = {
  unverified: "Not verified",
  pending: "Verification pending",
  verified: "Ghana Card verified",
  rejected: "Verification rejected",
  suspended: "Verification suspended",
};

export function verificationLabel(state: VerificationState): string {
  return VERIFICATION_LABELS[state];
}
