import { describe, expect, it } from "vitest";
import {
  addMonths,
  formatTimeRemaining,
  progressPercent,
  timeRemaining,
  totalDays,
} from "../dates";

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

describe("timeRemaining", () => {
  it("breaks a tenancy into months, weeks and days", () => {
    const remaining = timeRemaining(
      "2026-01-01T00:00:00.000Z",
      "2026-10-26T00:00:00.000Z",
    );

    expect(remaining.expired).toBe(false);
    expect(remaining.months).toBe(9);
    expect(remaining.weeks).toBe(3);
    expect(remaining.days).toBe(4);
    expect(formatTimeRemaining(remaining)).toBe("9 months 3 weeks 4 days");
  });

  it("uses singular units and falls back to clock units on the final day", () => {
    expect(
      formatTimeRemaining(
        timeRemaining(
          "2026-01-01T00:00:00.000Z",
          "2026-02-09T00:00:00.000Z",
        ),
      ),
    ).toBe("1 month 1 week 1 day");

    expect(
      formatTimeRemaining(
        timeRemaining(
          "2026-01-01T00:00:00.000Z",
          "2026-01-01T05:30:10.000Z",
        ),
      ),
    ).toBe("5 hours 30 minutes 10 seconds");
  });

  it("marks elapsed tenancies as expired", () => {
    const remaining = timeRemaining(
      "2026-01-01T00:00:00.000Z",
      "2026-01-01T00:00:00.000Z",
    );
    expect(remaining.expired).toBe(true);
    expect(remaining.totalMs).toBe(0);
    expect(formatTimeRemaining(remaining)).toBe("Tenancy ended");
  });

  it("clamps progress to 0–100 and counts whole days", () => {
    const start = "2026-01-01T00:00:00.000Z";
    const end = "2026-01-11T00:00:00.000Z";
    expect(progressPercent(start, end, start)).toBe(0);
    expect(progressPercent(start, end, "2026-01-06T00:00:00.000Z")).toBe(50);
    expect(progressPercent(start, end, "2026-02-01T00:00:00.000Z")).toBe(100);
    expect(totalDays(timeRemaining(start, end))).toBe(10);
  });
});
