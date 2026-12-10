import { describe, expect, it } from "vitest";
import { rentReminderSchedule, tenancyPeriod } from "../tenancy";

describe("tenancy", () => {
  it("derives the end of a tenancy from its term", () => {
    expect(tenancyPeriod("2026-01-10T00:00:00.000Z", 12)).toEqual({
      startAt: "2026-01-10T00:00:00.000Z",
      endAt: "2027-01-10T00:00:00.000Z",
    });

    // Jan 31 clamps to the last day of shorter months.
    expect(tenancyPeriod("2026-01-31T00:00:00.000Z", 3).endAt).toBe(
      "2026-04-30T00:00:00.000Z",
    );

    expect(() => tenancyPeriod("2026-01-01T00:00:00.000Z", 0)).toThrow(
      RangeError,
    );
  });

  it("schedules reminders every three months, excluding the end date", () => {
    const reminders = rentReminderSchedule(
      "2026-01-10T00:00:00.000Z",
      "2027-01-10T00:00:00.000Z",
    );

    expect(reminders).toEqual([
      { index: 1, dueAt: "2026-04-10T00:00:00.000Z" },
      { index: 2, dueAt: "2026-07-10T00:00:00.000Z" },
      { index: 3, dueAt: "2026-10-10T00:00:00.000Z" },
    ]);
  });

  it("returns fewer reminders for short tenancies", () => {
    expect(
      rentReminderSchedule(
        "2026-01-10T00:00:00.000Z",
        "2026-07-10T00:00:00.000Z",
      ),
    ).toEqual([{ index: 1, dueAt: "2026-04-10T00:00:00.000Z" }]);

    expect(
      rentReminderSchedule(
        "2026-01-10T00:00:00.000Z",
        "2026-04-01T00:00:00.000Z",
      ),
    ).toEqual([]);
  });
});
