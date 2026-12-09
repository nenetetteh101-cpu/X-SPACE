/**
 * Add calendar months to an ISO date, clamping to the last day of the target
 * month (e.g. 2026-01-31 + 1 month -> 2026-02-28). Returns an ISO string.
 */
export function addMonths(isoDate: string, months: number): string {
  if (!Number.isInteger(months)) {
    throw new RangeError("months must be an integer");
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`invalid date: ${isoDate}`);
  }

  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);

  const daysInTargetMonth = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
  ).getUTCDate();

  date.setUTCDate(Math.min(day, daysInTargetMonth));
  return date.toISOString();
}
