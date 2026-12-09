import { beforeEach, describe, expect, it } from "vitest";
import {
  AI_RATE_LIMIT,
  AI_RATE_WINDOW_MS,
  checkRateLimit,
  resetRateLimits,
} from "@/lib/server/ai/rate-limit";

beforeEach(() => {
  resetRateLimits();
});

describe("checkRateLimit", () => {
  it("allows up to the limit, then blocks with a retry hint", () => {
    const now = 1_000_000;
    for (let i = 0; i < AI_RATE_LIMIT; i += 1) {
      expect(checkRateLimit("user-1", now).allowed).toBe(true);
    }

    const blocked = checkRateLimit("user-1", now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("frees the window once it slides past the hits", () => {
    const now = 1_000_000;
    for (let i = 0; i < AI_RATE_LIMIT; i += 1) {
      checkRateLimit("user-1", now);
    }
    expect(checkRateLimit("user-1", now).allowed).toBe(false);
    expect(checkRateLimit("user-1", now + AI_RATE_WINDOW_MS + 1).allowed).toBe(
      true,
    );
  });

  it("tracks each user separately", () => {
    const now = 1_000_000;
    for (let i = 0; i < AI_RATE_LIMIT; i += 1) {
      checkRateLimit("user-1", now);
    }
    expect(checkRateLimit("user-1", now).allowed).toBe(false);
    expect(checkRateLimit("user-2", now).allowed).toBe(true);
  });
});
