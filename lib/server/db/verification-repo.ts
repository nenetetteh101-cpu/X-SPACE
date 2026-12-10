import {
  allocateLandlordCode,
} from "@/lib/core/landlord-code";
import type { VerificationState } from "@/lib/core/workflows";
import type { Db } from "./client";

export interface LandlordVerification {
  userId: string;
  landlordCode: string | null;
  ghanaCardNumber: string | null;
  verificationState: VerificationState;
  submittedAt: string | null;
  verifiedAt: string | null;
}

type Row = Record<string, unknown>;

function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function rowToVerification(row: Row): LandlordVerification {
  return {
    userId: String(row.id),
    landlordCode: nullableString(row.landlord_code),
    ghanaCardNumber: nullableString(row.ghana_card_number),
    verificationState:
      (row.verification_state as VerificationState | undefined) ??
      "unverified",
    submittedAt: nullableString(row.verification_submitted_at),
    verifiedAt: nullableString(row.verification_verified_at),
  };
}

export async function getLandlordVerification(
  db: Db,
  userId: string,
): Promise<LandlordVerification | undefined> {
  const rows = await db.query<Row>(
    `SELECT id, landlord_code, ghana_card_number, verification_state,
            verification_submitted_at, verification_verified_at
       FROM users WHERE id = $1`,
    [userId],
  );
  return rows[0] ? rowToVerification(rows[0]) : undefined;
}

export async function saveLandlordVerification(
  db: Db,
  input: {
    userId: string;
    ghanaCardNumber: string;
    verificationState: VerificationState;
    submittedAt?: string | null;
    verifiedAt?: string | null;
  },
): Promise<void> {
  await db.query(
    `UPDATE users
        SET ghana_card_number = $2,
            verification_state = $3,
            verification_submitted_at = COALESCE($4, verification_submitted_at),
            verification_verified_at = COALESCE($5, verification_verified_at)
      WHERE id = $1`,
    [
      input.userId,
      input.ghanaCardNumber,
      input.verificationState,
      input.submittedAt ?? null,
      input.verifiedAt ?? null,
    ],
  );
}

/**
 * Allocates the stable `XPLD-YYYY-NNNNNN` code shown on listings. New landlords
 * get one when their Ghana Card is verified; seeded landlords already have one.
 */
export async function ensureLandlordCode(
  db: Db,
  userId: string,
  year: number,
): Promise<string> {
  const existing = await db.query<{ landlord_code: string | null }>(
    "SELECT landlord_code FROM users WHERE id = $1",
    [userId],
  );
  if (existing[0]?.landlord_code) return String(existing[0].landlord_code);

  const countRows = await db.query<{ c: string | number }>(
    "SELECT COUNT(*) AS c FROM users WHERE landlord_code IS NOT NULL",
  );
  let next = Number(countRows[0]?.c ?? 0) + 1;

  const code = await allocateLandlordCode({
    year,
    nextSequence: async () => {
      const sequence = ((next - 1) % 999_999) + 1;
      next += 1;
      return sequence;
    },
    exists: async (candidate) => {
      const rows = await db.query<{ id: string }>(
        "SELECT id FROM users WHERE landlord_code = $1",
        [candidate],
      );
      return rows.length > 0;
    },
  });

  // Conditional update so a concurrent verification cannot overwrite a code.
  await db.query(
    "UPDATE users SET landlord_code = $1 WHERE id = $2 AND landlord_code IS NULL",
    [code, userId],
  );

  const saved = await db.query<{ landlord_code: string | null }>(
    "SELECT landlord_code FROM users WHERE id = $1",
    [userId],
  );
  return saved[0]?.landlord_code ? String(saved[0].landlord_code) : code;
}
