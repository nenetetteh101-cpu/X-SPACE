import type { DatabaseSync } from "node:sqlite";
import type { Role } from "@/lib/core/rbac";
import type { StoredUser, UserStore } from "@/lib/core/auth";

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

/** SQLite-backed accounts. Drop-in replacement for the old JSON file store. */
export class SqliteUserStore implements UserStore {
  constructor(private readonly db: DatabaseSync) {}

  async findById(id: string): Promise<StoredUser | undefined> {
    const row = this.db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(id) as Row | undefined;
    return row ? rowToUser(row) : undefined;
  }

  async findByEmail(email: string): Promise<StoredUser | undefined> {
    const row = this.db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(email.trim().toLowerCase()) as Row | undefined;
    return row ? rowToUser(row) : undefined;
  }

  async findByGoogleSub(sub: string): Promise<StoredUser | undefined> {
    const row = this.db
      .prepare("SELECT * FROM users WHERE google_sub = ?")
      .get(sub) as Row | undefined;
    return row ? rowToUser(row) : undefined;
  }

  async create(user: StoredUser): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO users
           (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
      )
      .run(
        user.id,
        user.email.trim().toLowerCase(),
        user.name,
        user.role,
        user.passwordHash ?? null,
        user.googleSub ?? null,
        user.createdAt,
      );
  }

  async update(user: StoredUser): Promise<void> {
    const result = this.db
      .prepare(
        `UPDATE users
            SET email = ?, name = ?, role = ?, password_hash = ?, google_sub = ?
          WHERE id = ?`,
      )
      .run(
        user.email.trim().toLowerCase(),
        user.name,
        user.role,
        user.passwordHash ?? null,
        user.googleSub ?? null,
        user.id,
      );
    if (Number(result.changes) === 0) throw new Error("user not found");
  }
}
