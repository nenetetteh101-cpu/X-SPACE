const CODE_RE = /^XPLD-(\d{4})-(\d{6})$/;

/**
 * Format a landlord code, e.g. XPLD-2026-008521.
 * Year is 2000–9999, sequence is 1–999999.
 */
export function formatLandlordCode(year: number, sequence: number): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw new RangeError("year must be a four-digit integer between 2000 and 9999");
  }
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999999) {
    throw new RangeError("sequence must be an integer between 1 and 999999");
  }
  return `XPLD-${year}-${String(sequence).padStart(6, "0")}`;
}

export function isValidLandlordCode(code: string): boolean {
  return CODE_RE.test(code);
}

export function parseLandlordCode(code: string): {
  year: number;
  sequence: number;
} {
  const match = CODE_RE.exec(code);
  if (!match) {
    throw new Error(`invalid landlord code: ${code}`);
  }
  return { year: Number(match[1]), sequence: Number(match[2]) };
}

/**
 * Allocate a unique landlord code. `nextSequence` returns a candidate number and
 * `exists` checks the datastore. Retries on collision so concurrent inserts don't
 * produce duplicates (the unique DB constraint remains the final guard).
 */
export async function allocateLandlordCode(params: {
  year: number;
  nextSequence: () => Promise<number>;
  exists: (code: string) => Promise<boolean>;
  maxAttempts?: number;
}): Promise<string> {
  const maxAttempts = params.maxAttempts ?? 5;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const sequence = await params.nextSequence();
    const code = formatLandlordCode(params.year, sequence);
    if (!(await params.exists(code))) {
      return code;
    }
  }
  throw new Error("could not allocate a unique landlord code");
}
