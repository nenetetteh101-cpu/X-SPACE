import { describe, expect, it } from "vitest";
import { createSessionToken, verifySessionToken } from "../session";

const SECRET = "test-secret-at-least-16-chars";
const NOW = Date.parse("2026-01-01T00:00:00Z");

describe("session tokens", () => {
  it("round-trips a valid token", () => {
    const token = createSessionToken(
      { sub: "user-1", role: "landlord" },
      SECRET,
      3600,
      NOW,
    );
    const payload = verifySessionToken(token, SECRET, NOW);
    expect(payload).toMatchObject({ sub: "user-1", role: "landlord" });
    expect(payload?.exp).toBeGreaterThan(payload?.iat ?? 0);
  });

  it("rejects a tampered token", () => {
    const token = createSessionToken(
      { sub: "user-1", role: "tenant" },
      SECRET,
      3600,
      NOW,
    );
    const [data, signature] = token.split(".");
    const forged = `${Buffer.from(
      JSON.stringify({ sub: "admin", role: "admin", iat: 0, exp: 9999999999 }),
    ).toString("base64url")}.${signature}`;
    expect(verifySessionToken(forged, SECRET, NOW)).toBeNull();
    expect(verifySessionToken(`${data}.deadbeef`, SECRET, NOW)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    const token = createSessionToken(
      { sub: "user-1", role: "tenant" },
      SECRET,
      3600,
      NOW,
    );
    expect(verifySessionToken(token, "different-secret-value", NOW)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = createSessionToken(
      { sub: "user-1", role: "tenant" },
      SECRET,
      60,
      NOW,
    );
    expect(verifySessionToken(token, SECRET, NOW + 61_000)).toBeNull();
  });

  it("rejects garbage", () => {
    expect(verifySessionToken("", SECRET, NOW)).toBeNull();
    expect(verifySessionToken("garbage", SECRET, NOW)).toBeNull();
  });
});
