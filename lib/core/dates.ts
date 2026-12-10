const MS_PER_SECOND = 1_000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
/** Guard against runaway loops if a caller supplies an absurd timestamp. */
const MAX_CALENDAR_MONTHS = 1_200;

function parseDate(value: string | Date, label: string): Date {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`invalid ${label}: ${String(value)}`);
  }
  return date;
}

/**
 * Add calendar months to an ISO date, clamping to the last day of the target
 * month (e.g. 2026-01-31 + 1 month -> 2026-02-28). Returns an ISO string.
 */
export function addMonths(isoDate: string, months: number): string {
  if (!Number.isInteger(months)) {
    throw new RangeError("months must be an integer");
  }
  const date = parseDate(isoDate, "date");

  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);

  const daysInTargetMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();

  date.setUTCDate(Math.min(day, daysInTargetMonth));
  return date.toISOString();
}

/** Calendar breakdown of the time between two instants. */
export interface TimeRemaining {
  months: number;
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Whole milliseconds left, clamped at zero. */
  totalMs: number;
  expired: boolean;
}

/**
 * Breaks the distance from `from` to `to` into calendar months followed by
 * weeks, days, hours, minutes and seconds. Month arithmetic uses `addMonths`
 * so the result matches tenancy dates (e.g. Jan 31 -> Feb 28).
 */
export function timeRemaining(
  from: string | Date,
  to: string | Date,
): TimeRemaining {
  const start = parseDate(from, "start date");
  const end = parseDate(to, "end date");
  const totalMs = Math.max(0, end.getTime() - start.getTime());

  if (totalMs === 0) {
    return {
      months: 0,
      weeks: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMs: 0,
      expired: true,
    };
  }

  const startIso = start.toISOString();
  let months = 0;
  while (
    months < MAX_CALENDAR_MONTHS &&
    Date.parse(addMonths(startIso, months + 1)) <= end.getTime()
  ) {
    months += 1;
  }

  let rest = end.getTime() - Date.parse(addMonths(startIso, months));
  const days = Math.floor(rest / MS_PER_DAY);
  rest -= days * MS_PER_DAY;
  const hours = Math.floor(rest / MS_PER_HOUR);
  rest -= hours * MS_PER_HOUR;
  const minutes = Math.floor(rest / MS_PER_MINUTE);
  rest -= minutes * MS_PER_MINUTE;
  const seconds = Math.floor(rest / MS_PER_SECOND);

  return {
    months,
    weeks: Math.floor(days / 7),
    days: days % 7,
    hours,
    minutes,
    seconds,
    totalMs,
    expired: false,
  };
}

function plural(value: number, unit: string): string {
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

/**
 * Human-readable countdown, e.g. "9 months 3 weeks 4 days" or
 * "5 hours 30 minutes 10 seconds" for the final day.
 */
export function formatTimeRemaining(remaining: TimeRemaining): string {
  if (remaining.expired) return "Tenancy ended";

  const parts: string[] = [];
  if (remaining.months > 0) parts.push(plural(remaining.months, "month"));
  if (remaining.weeks > 0) parts.push(plural(remaining.weeks, "week"));
  if (remaining.days > 0) parts.push(plural(remaining.days, "day"));

  if (parts.length === 0) {
    if (remaining.hours > 0) parts.push(plural(remaining.hours, "hour"));
    if (remaining.minutes > 0) parts.push(plural(remaining.minutes, "minute"));
    if (remaining.seconds > 0) parts.push(plural(remaining.seconds, "second"));
  }

  return parts.length > 0 ? parts.join(" ") : "less than a second";
}

/** Percentage of the tenancy elapsed, clamped to 0–100. */
export function progressPercent(
  start: string | Date,
  end: string | Date,
  now: string | Date,
): number {
  const startMs = parseDate(start, "start date").getTime();
  const endMs = parseDate(end, "end date").getTime();
  const nowMs = parseDate(now, "now").getTime();

  if (endMs <= startMs) return nowMs >= endMs ? 100 : 0;
  const percent = ((nowMs - startMs) / (endMs - startMs)) * 100;
  return Math.min(100, Math.max(0, percent));
}

/** Number of whole days in a duration, rounded down. */
export function totalDays(remaining: TimeRemaining): number {
  return Math.floor(remaining.totalMs / MS_PER_DAY);
}
