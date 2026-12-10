import { addMonths } from "./dates";

/** Tenants receive a rent reminder every three months of an active tenancy. */
export const RENT_REMINDER_INTERVAL_MONTHS = 3;

export interface TenancyPeriod {
  startAt: string;
  endAt: string;
}

export interface ScheduledRentReminder {
  /** 1 = first three-month check-in, 2 = second, and so on. */
  index: number;
  dueAt: string;
}

/** Derives the end of a tenancy from its start and term length. */
export function tenancyPeriod(startAt: string, months: number): TenancyPeriod {
  if (!Number.isInteger(months) || months <= 0) {
    throw new RangeError("months must be a positive integer");
  }
  return { startAt, endAt: addMonths(startAt, months) };
}

/**
 * Reminder dates for a tenancy: start + 3 months, start + 6 months, and so on.
 * Reminders falling on or after the tenancy end are excluded.
 */
export function rentReminderSchedule(
  startAt: string,
  endAt: string,
  intervalMonths: number = RENT_REMINDER_INTERVAL_MONTHS,
): ScheduledRentReminder[] {
  if (!Number.isInteger(intervalMonths) || intervalMonths <= 0) {
    throw new RangeError("intervalMonths must be a positive integer");
  }
  const startMs = Date.parse(startAt);
  const endMs = Date.parse(endAt);
  if (!Number.isFinite(startMs)) throw new RangeError(`invalid start: ${startAt}`);
  if (!Number.isFinite(endMs)) throw new RangeError(`invalid end: ${endAt}`);

  const reminders: ScheduledRentReminder[] = [];
  for (let index = 1; index <= 400; index += 1) {
    const dueAt = addMonths(startAt, intervalMonths * index);
    if (Date.parse(dueAt) >= endMs) break;
    reminders.push({ index, dueAt });
  }
  return reminders;
}
