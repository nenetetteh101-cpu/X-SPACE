import { createHmac, timingSafeEqual } from "node:crypto";
import type { Role } from "../rbac";

const ROLES: readonly Role[] = ["landlord", "tenant", "inspector", "admin"];

export interface SessionPayload {
  sub: string;
  role: Role;
  /** Issued-at, Unix seconds. */
  iat: number;
  /** Expiry, Unix seconds. */
  exp: number;
}

export const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function createSessionToken(
  input: { sub: string; role: Role },
  secret: string,
  ttlSeconds: number = DEFAULT_SESSION_TTL_SECONDS,
  now: number = Date.now(),
): string {
  if (!secret) throw new Error("session secret is required");
  const iat = Math.floor(now / 1000);
  const payload: SessionPayload = {
    sub: input.sub,
    role: input.role,
    iat,
    exp: iat + ttlSeconds,
  };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data, secret)}`;
}

/** Returns the payload when the signature is valid and unexpired, else null. */
export function verifySessionToken(
  token: string,
  secret: string,
  now: number = Date.now(),
): SessionPayload | null {
  if (!secret) return null;
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;

  const data = token.slice(0, separator);
  const provided = Buffer.from(token.slice(separator + 1));
  const expected = Buffer.from(sign(data, secret));

  if (
    provided.length !== expected.length ||
    !timingSafeEqual(provided, expected)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8"),
    ) as SessionPayload;
    if (
      typeof payload.sub !== "string" ||
      typeof payload.exp !== "number" ||
      !ROLES.includes(payload.role)
    ) {
      return null;
    }
    if (payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}
