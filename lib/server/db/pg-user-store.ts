import type { Role } from "@/lib/core/rbac";
import type { StoredUser, UserStore } from "@/lib/core/auth";
import type { Db } from "./client";

type Row = Record<string, unknown>;

function rowToUser(row: Row): StoredUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role: String(row.role) as Role,
    passwordHash:
      row.password_hash === null || row.password_hash === undefined
        ? null
        : String(row.password_hash),
    googleSub:
      row.google_sub === null || row.google_sub === undefined
        ? undefined
        : String(row.google_sub),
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
         (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NULL, $7)`,
      [
        user.id,
        user.email.trim().toLowerCase(),
        user.name,
        user.role,
        user.passwordHash ?? null,
        user.googleSub ?? null,
        user.createdAt,
      ],
    );
  }

  async update(user: StoredUser): Promise<void> {
    const rows = await this.db.query<{ id: string }>(
      `UPDATE users
          SET email = $1, name = $2, role = $3, password_hash = $4, google_sub = $5
        WHERE id = $6
        RETURNING id`,
      [
        user.email.trim().toLowerCase(),
        user.name,
        user.role,
        user.passwordHash ?? null,
        user.googleSub ?? null,
        user.id,
      ],
    );
    if (rows.length === 0) throw new Error("user not found");
  }
}
