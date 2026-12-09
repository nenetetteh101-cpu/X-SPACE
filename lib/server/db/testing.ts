import { PGlite } from "@electric-sql/pglite";
import type { Db } from "./client";
import { SCHEMA_SQL } from "./schema";
import { seedIfEmpty } from "./seed";

export interface TestDb extends Db {
  close(): Promise<void>;
}

/**
 * Test-only database powered by PGlite (in-process Postgres compiled to WASM).
 * It speaks the same SQL as Neon, so the repositories are exercised for real
 * without a network connection. Imported only from tests.
 */
export async function openTestDatabase(
  options: { seed?: boolean; dataDir?: string } = {},
): Promise<TestDb> {
  const client = new PGlite(options.dataDir ?? "memory://");
  await client.waitReady;
  await client.exec(SCHEMA_SQL);

  const db: TestDb = {
    async query<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
      const result = await client.query<T>(text, params);
      return result.rows;
    },
    close: () => client.close(),
  };

  if (options.seed) await seedIfEmpty(db);
  return db;
}
