import { AuthService } from "@/lib/core/auth";
import { getDb } from "@/lib/server/db/client";
import { PgUserStore } from "@/lib/server/db/pg-user-store";

/**
 * Builds an AuthService backed by Postgres (`users` table). The store is cheap
 * to construct, and `getDb()` caches the underlying connection, so there is no
 * need to memoise the service across requests.
 */
export async function getAuthService(): Promise<AuthService> {
  return new AuthService(new PgUserStore(await getDb()));
}
