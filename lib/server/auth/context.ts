import { cookies } from "next/headers";
import {
  createSessionToken,
  toPublicUser,
  verifySessionToken,
  type PublicUser,
  type SessionPayload,
  type StoredUser,
} from "@/lib/core/auth";
import type { Role } from "@/lib/core/rbac";
import { getAuthService } from "./instance";

export const SESSION_COOKIE = "xp_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function getSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set (16+ characters) in production.");
  }
  return "x-pace-dev-secret-change-me-please";
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function createSessionTokenFor(user: { id: string; role: Role }): string {
  return createSessionToken(
    { sub: user.id, role: user.role },
    getSecret(),
    SESSION_TTL_SECONDS,
  );
}

/** Sets the session cookie. Only callable from Server Actions / Route Handlers. */
export async function createSession(user: StoredUser): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, createSessionTokenFor(user), sessionCookieOptions());
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
}

export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token, getSecret());
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const session = await getSession();
  if (!session) return null;
  const auth = await getAuthService();
  const user = await auth.findById(session.sub);
  return user ? toPublicUser(user) : null;
}
