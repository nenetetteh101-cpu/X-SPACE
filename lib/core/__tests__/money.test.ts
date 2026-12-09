import { describe, expect, it } from "vitest";
import { applyBps, formatGhs } from "../money";

describe("money", () => {
  it("applies basis points", () => {
    expect(applyBps(100_000, 500)).toBe(5_000);
    expect(applyBps(100_000, 0)).toBe(0);
    expect(applyBps(100_000, 10_000)).toBe(100_000);
  });

  it("rounds half up to the nearest pesewa", () => {
    // 3333 * 5% = 166.65 -> 167
    expect(applyBps(3_333, 500)).toBe(167);
    // 1 * 50% = 0.5 -> 1
    expect(applyBps(1, 5_000)).toBe(1);
    // 2 * 50% = 1
    expect(applyBps(2, 5_000)).toBe(1);
  });

  it("rejects invalid input", () => {
    expect(() => applyBps(-1, 500)).toThrow(RangeError);
    expect(() => applyBps(1.5, 500)).toThrow(RangeError);
    expect(() => applyBps(100, 10_001)).toThrow(RangeError);
    expect(() => applyBps(100, -1)).toThrow(RangeError);
  });

  it("formats minor units", () => {
    expect(formatGhs(105_000)).toBe("1050.00");
    expect(formatGhs(5)).toBe("0.05");
    expect(formatGhs(0)).toBe("0.00");
    expect(formatGhs(-1_250)).toBe("-12.50");
    expect(() => formatGhs(1.1)).toThrow(RangeError);
  });
});
