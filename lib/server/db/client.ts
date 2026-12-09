import { neon } from "@neondatabase/serverless";
import { SCHEMA_SQL } from "./schema";
import { seedIfEmpty } from "./seed";

/**
 * Minimal, driver-agnostic query interface. Production runs on Neon Postgres
 * over HTTP (`@neondatabase/serverless`); tests run on PGlite (see testing.ts).
 * Queries use Postgres `$1`, `$2` placeholders and return plain row objects.
 */
export interface Db {
  query<T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ): Promise<T[]>;
}

function seedEnabled(): boolean {
  if (process.env.XP_SEED === "true") return true;
  if (process.env.XP_SEED === "false") return false;
  // Seed demo landlords/rooms in local dev only — never in tests or production.
  return process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test";
}

/** Applies the schema one statement at a time (HTTP drivers reject batches). */
export async function applySchema(db: Db): Promise<void> {
  const statements = SCHEMA_SQL.split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
  for (const statement of statements) {
    try {
      await db.query(statement);
    } catch {
      // Two cold-start instances can race on CREATE ... IF NOT EXISTS; the
      // loser sees the object created by the winner, so a retry is a no-op.
      await db.query(statement);
    }
  }
}

let cached: Promise<Db> | null = null;

async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add your Neon Postgres connection string " +
        "(Vercel → Project → Settings → Environment Variables).",
    );
  }

  const sql = neon(url);
  const db: Db = {
    async query<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
      return (await sql.query(text, params)) as T[];
    },
  };

  await applySchema(db);
  if (seedEnabled()) await seedIfEmpty(db);
  return db;
}

/**
 * Process-wide database handle used by the app at request time. The schema is
 * applied once per process (idempotent) and demo data is seeded only when
 * `XP_SEED=true` or in local development.
 */
export function getDb(): Promise<Db> {
  cached ??= createDb();
  return cached;
}
