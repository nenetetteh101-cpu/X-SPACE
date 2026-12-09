/**
 * Money is stored and computed in integer minor units (pesewas).
 * GH₵1.00 = 100 pesewas. Never use floats for money.
 */
export type Minor = number;

export function assertInteger(value: number, name: string): void {
  if (!Number.isInteger(value)) {
    throw new RangeError(`${name} must be an integer`);
  }
}

export function assertNonNegativeInteger(value: number, name: string): void {
  assertInteger(value, name);
  if (value < 0) {
    throw new RangeError(`${name} must be >= 0`);
  }
}

/** Basis points: 1% = 100 bps, 100% = 10000 bps. */
export function assertBps(value: number, name: string): void {
  assertNonNegativeInteger(value, name);
  if (value > 10000) {
    throw new RangeError(`${name} must be <= 10000 basis points`);
  }
}

/** Apply basis points to an integer minor-unit amount, rounding half up. */
export function applyBps(amountMinor: Minor, bps: number): Minor {
  assertNonNegativeInteger(amountMinor, "amountMinor");
  assertBps(bps, "bps");
  return Math.round((amountMinor * bps) / 10000);
}

/** Format minor units as a plain decimal string, e.g. 105000 -> "1050.00". */
export function formatGhs(amountMinor: Minor): string {
  assertInteger(amountMinor, "amountMinor");
  const sign = amountMinor < 0 ? "-" : "";
  const abs = Math.abs(amountMinor);
  return `${sign}${(abs / 100).toFixed(2)}`;
}
