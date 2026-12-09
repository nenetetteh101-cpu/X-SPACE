import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { StoredUser } from "@/lib/core/auth";
import { SCHEMA_SQL } from "./schema";
import { seedIfEmpty } from "./seed";

function seedEnabled(): boolean {
  if (process.env.XP_SEED === "true") return true;
  if (process.env.XP_SEED === "false") return false;
  // Seed demo landlords/rooms in local dev only — never in tests or production.
  return process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test";
}

export interface OpenDatabaseOptions {
  /** Seed demo landlords and rooms. Defaults to dev-only. */
  seed?: boolean;
  /**
   * Import accounts from the legacy JSON store (`users.json`) the first time the
   * users table is empty. Defaults to `users.json` next to the database file.
   * Pass `null` to disable.
   */
  migrateJsonPath?: string | null;
}

/**
 * Optional one-time import of accounts from the previous JSON store, so local
 * accounts survive the switch to SQLite. Best-effort: malformed files are
 * ignored. Dev/deployment convenience only.
 */
function migrateLegacyUsers(db: DatabaseSync, jsonPath: string | undefined): void {
  if (!jsonPath || !existsSync(jsonPath)) return;

  const row = db.prepare("SELECT COUNT(*) AS c FROM users").get() as
    | { c: number | bigint }
    | undefined;
  if (row && Number(row.c) > 0) return;

  let users: StoredUser[];
  try {
    users = JSON.parse(
      readFileSync(/*turbopackIgnore: true*/ jsonPath, "utf8"),
    ) as StoredUser[];
  } catch {
    return;
  }
  if (!Array.isArray(users) || users.length === 0) return;

  const insert = db.prepare(
    `INSERT OR IGNORE INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
  );
  for (const user of users) {
    insert.run(
      user.id,
      user.email,
      user.name,
      user.role,
      user.passwordHash ?? null,
      user.googleSub ?? null,
      user.createdAt,
    );
  }
}

/**
 * Opens (or creates) a SQLite database, applies the schema idempotently and
 * optionally seeds demo data. Pass `":memory:"` for an isolated test database.
 */
export function openDatabase(
  filePath: string,
  options: OpenDatabaseOptions = {},
): DatabaseSync {
  if (filePath !== ":memory:") {
    mkdirSync(dirname(filePath), { recursive: true });
  }

  const db = new DatabaseSync(filePath, { timeout: 5_000 });
  db.exec("PRAGMA foreign_keys = ON;");
  if (filePath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec(SCHEMA_SQL);

  const migratePath =
    options.migrateJsonPath === null
      ? undefined
      : (options.migrateJsonPath ??
        (filePath === ":memory:"
          ? undefined
          : join(dirname(filePath), "users.json")));
  migrateLegacyUsers(db, migratePath);

  if (options.seed ?? seedEnabled()) {
    seedIfEmpty(db);
  }

  return db;
}

let cached: DatabaseSync | null = null;
let cachedPath: string | null = null;

/** Process-wide database handle used by the app at request time. */
export function getDb(): DatabaseSync {
  const dataDir = process.env.XP_DATA_DIR ?? join(process.cwd(), ".data");
  const path = process.env.XP_DB_PATH ?? join(dataDir, "xpace.db");
  if (cached && cachedPath === path) return cached;

  cached = openDatabase(path);
  cachedPath = path;
  return cached;
}
