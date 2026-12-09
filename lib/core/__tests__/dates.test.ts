import { describe, expect, it } from "vitest";
import { addMonths } from "../dates";

describe("dates", () => {
  it("adds whole months", () => {
    expect(addMonths("2026-01-15T00:00:00.000Z", 12)).toBe(
      "2027-01-15T00:00:00.000Z",
    );
    expect(addMonths("2026-03-01T00:00:00.000Z", 2)).toBe(
      "2026-05-01T00:00:00.000Z",
    );
  });

  it("clamps to the last day of the target month", () => {
    expect(addMonths("2026-01-31T00:00:00.000Z", 1)).toBe(
      "2026-02-28T00:00:00.000Z",
    );
    expect(addMonths("2024-01-31T00:00:00.000Z", 1)).toBe(
      "2024-02-29T00:00:00.000Z",
    );
  });

  it("rejects invalid input", () => {
    expect(() => addMonths("not-a-date", 1)).toThrow(RangeError);
    expect(() => addMonths("2026-01-01T00:00:00.000Z", 1.5)).toThrow(RangeError);
  });
});
