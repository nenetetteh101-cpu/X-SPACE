import type { Role } from "@/lib/core/rbac";
import type { StoredUser, UserStore } from "@/lib/core/auth";
import type { VerificationState } from "@/lib/core/workflows";
import type { Db } from "./client";

type Row = Record<string, unknown>;

function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

function rowToUser(row: Row): StoredUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role: String(row.role) as Role,
    passwordHash: nullableString(row.password_hash),
    googleSub:
      row.google_sub === null || row.google_sub === undefined
        ? undefined
        : String(row.google_sub),
    landlordCode: nullableString(row.landlord_code),
    ghanaCardNumber: nullableString(row.ghana_card_number),
    verificationState:
      (row.verification_state as VerificationState | undefined) ??
      "unverified",
    verificationSubmittedAt: nullableString(row.verification_submitted_at),
    verificationVerifiedAt: nullableString(row.verification_verified_at),
    createdAt: String(row.created_at),
  };
}

/** Postgres-backed accounts (Neon in production, PGlite in tests). */
export class PgUserStore implements UserStore {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<StoredUser | undefined> {
    const rows = await this.db.query<Row>(
      "SELECT * FROM users WHERE id = $1",
      [id],
    );
    return rows[0] ? rowToUser(rows[0]) : undefined;
  }

  async findByEmail(email: string): Promise<StoredUser | undefined> {
    const rows = await this.db.query<Row>(
      "SELECT * FROM users WHERE email = $1",
      [email.trim().toLowerCase()],
    );
    return rows[0] ? rowToUser(rows[0]) : undefined;
  }

  async findByGoogleSub(sub: string): Promise<StoredUser | undefined> {
    const rows = await this.db.query<Row>(
      "SELECT * FROM users WHERE google_sub = $1",
      [sub],
    );
    return rows[0] ? rowToUser(rows[0]) : undefined;
  }

  async create(user: StoredUser): Promise<void> {
    await this.db.query(
      `INSERT INTO users
         (id, email, name, role, password_hash, google_sub, landlord_code,
          ghana_card_number, verification_state, verification_submitted_at,
          verification_verified_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        user.id,
        user.email.trim().toLowerCase(),
        user.name,
        user.role,
        user.passwordHash ?? null,
        user.googleSub ?? null,
        user.landlordCode ?? null,
        user.ghanaCardNumber ?? null,
        user.verificationState ?? "unverified",
        user.verificationSubmittedAt ?? null,
        user.verificationVerifiedAt ?? null,
        user.createdAt,
      ],
    );
  }

  async update(user: StoredUser): Promise<void> {
    const rows = await this.db.query<{ id: string }>(
      `UPDATE users
          SET email = $1, name = $2, role = $3, password_hash = $4,
              google_sub = $5, landlord_code = $6, ghana_card_number = $7,
              verification_state = $8, verification_submitted_at = $9,
              verification_verified_at = $10
        WHERE id = $11
        RETURNING id`,
      [
        user.email.trim().toLowerCase(),
        user.name,
        user.role,
        user.passwordHash ?? null,
        user.googleSub ?? null,
        user.landlordCode ?? null,
        user.ghanaCardNumber ?? null,
        user.verificationState ?? "unverified",
        user.verificationSubmittedAt ?? null,
        user.verificationVerifiedAt ?? null,
        user.id,
      ],
    );
    if (rows.length === 0) throw new Error("user not found");
  }
}
