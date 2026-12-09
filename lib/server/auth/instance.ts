import { AuthService } from "@/lib/core/auth";
import { getDb } from "@/lib/server/db/client";
import { SqliteUserStore } from "@/lib/server/db/sqlite-user-store";

let cached: AuthService | null = null;

/**
 * Single AuthService instance backed by SQLite (`users` table).
 * Swap `SqliteUserStore` for a Prisma/Postgres `UserStore` later — the
 * `AuthService` depends only on the `UserStore` interface.
 */
export function getAuthService(): AuthService {
  if (!cached) {
    cached = new AuthService(new SqliteUserStore(getDb()));
  }
  return cached;
}
