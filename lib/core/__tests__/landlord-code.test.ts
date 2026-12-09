import { describe, expect, it, vi } from "vitest";
import {
  allocateLandlordCode,
  formatLandlordCode,
  isValidLandlordCode,
  parseLandlordCode,
} from "../landlord-code";

describe("landlord codes", () => {
  it("formats with zero padding", () => {
    expect(formatLandlordCode(2026, 8_521)).toBe("XPLD-2026-008521");
    expect(formatLandlordCode(2026, 1)).toBe("XPLD-2026-000001");
  });

  it("parses a round-trip", () => {
    const code = formatLandlordCode(2031, 42);
    expect(parseLandlordCode(code)).toEqual({ year: 2031, sequence: 42 });
  });

  it("validates the format", () => {
    expect(isValidLandlordCode("XPLD-2026-008521")).toBe(true);
    expect(isValidLandlordCode("XPLD-2026-8521")).toBe(false);
    expect(isValidLandlordCode("xpl-2026-008521")).toBe(false);
  });

  it("rejects out-of-range values", () => {
    expect(() => formatLandlordCode(1999, 1)).toThrow(RangeError);
    expect(() => formatLandlordCode(2026, 0)).toThrow(RangeError);
    expect(() => formatLandlordCode(2026, 1_000_000)).toThrow(RangeError);
    expect(() => parseLandlordCode("nope")).toThrow();
  });

  it("retries on collision and returns the first free code", async () => {
    const sequences = [1, 1, 2];
    let index = 0;
    const nextSequence = vi.fn(async () => sequences[index++]);
    const exists = vi.fn(async (code: string) => code === "XPLD-2026-000001");

    const code = await allocateLandlordCode({ year: 2026, nextSequence, exists });

    expect(code).toBe("XPLD-2026-000002");
    expect(nextSequence).toHaveBeenCalledTimes(3);
    expect(exists).toHaveBeenCalledTimes(3);
  });

  it("throws when no unique code can be allocated", async () => {
    await expect(
      allocateLandlordCode({
        year: 2026,
        nextSequence: async () => 1,
        exists: async () => true,
        maxAttempts: 3,
      }),
    ).rejects.toThrow(/unique landlord code/);
  });
});
