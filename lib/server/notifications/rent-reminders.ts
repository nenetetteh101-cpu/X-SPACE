import { addMonths, formatTimeRemaining, timeRemaining } from "@/lib/core/dates";
import { formatGhs } from "@/lib/core/money";
import { computeQuote } from "@/lib/core/pricing";
import {
  RENT_REMINDER_INTERVAL_MONTHS,
  rentReminderSchedule,
  type ScheduledRentReminder,
} from "@/lib/core/tenancy";
import type { Db } from "@/lib/server/db/client";

type Row = Record<string, unknown>;

interface ReminderBookingRow {
  id: string;
  tenant_id: string;
  tenant_name: string;
  tenant_email: string;
  room_title: string;
  room_location: string;
  monthly_rent_minor: number;
  months: number;
  tenancy_start_at: string | null;
  tenancy_end_at: string | null;
  updated_at: string;
}

export interface RentReminderRun {
  checkedBookings: number;
  createdReminders: number;
  emailedReminders: number;
}

function asString(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function asNumber(value: unknown): number {
  return Number(value);
}

function rowToBooking(row: Row): ReminderBookingRow {
  return {
    id: asString(row.id),
    tenant_id: asString(row.tenant_id),
    tenant_name: asString(row.tenant_name),
    tenant_email: asString(row.tenant_email),
    room_title: asString(row.room_title),
    room_location: asString(row.room_location),
    monthly_rent_minor: asNumber(row.monthly_rent_minor),
    months: asNumber(row.months),
    tenancy_start_at: row.tenancy_start_at
      ? asString(row.tenancy_start_at)
      : null,
    tenancy_end_at: row.tenancy_end_at ? asString(row.tenancy_end_at) : null,
    updated_at: asString(row.updated_at),
  };
}

function ghs(minor: number): string {
  const [whole, fraction] = formatGhs(minor).split(".");
  return `GH₵${Number(whole).toLocaleString("en-US")}${
    fraction === "00" ? "" : `.${fraction}`
  }`;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || "there";
}

/**
 * Best-effort email delivery. In-app notifications are always written; email is
 * only attempted when both Resend settings are present, so development and
 * tests never touch the network.
 */
async function deliverEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.REMINDER_FROM_EMAIL;
  if (!apiKey || !from || !input.to) return false;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: input.to,
        subject: input.subject,
        text: input.text,
      }),
    });
    if (!response.ok) {
      console.error(`[rent-reminders] email delivery failed (${response.status})`);
      return false;
    }
    return true;
  } catch (error) {
    console.error("[rent-reminders] email delivery error", error);
    return false;
  }
}

/**
 * Writes every reminder that has come due into the tenant's in-app inbox.
 * Safe to call repeatedly: `(booking_id, period_index)` is unique and the
 * reminder + notification are inserted in one statement. The Vercel cron route
 * calls this daily; `/bookings` also sweeps the current tenant so local demos
 * show reminders without waiting for cron.
 */
export async function sendDueRentReminders(
  db: Db,
  now: Date = new Date(),
  options: { userId?: string } = {},
): Promise<RentReminderRun> {
  const params: unknown[] = [];
  let tenantFilter = "";
  if (options.userId) {
    params.push(options.userId);
    tenantFilter = `AND b.tenant_id = $${params.length}`;
  }

  const rows = await db.query<Row>(
    `SELECT b.id, b.tenant_id, b.months, b.tenancy_start_at, b.tenancy_end_at,
            b.updated_at,
            u.name AS tenant_name, u.email AS tenant_email,
            r.title AS room_title, r.location AS room_location,
            r.monthly_rent_minor
       FROM bookings b
       JOIN users u ON u.id = b.tenant_id
       JOIN rooms r ON r.id = b.room_id
      WHERE b.state IN ('confirmed', 'active')
        ${tenantFilter}
      ORDER BY b.updated_at ASC`,
    params,
  );

  const bookings = rows.map(rowToBooking);
  const nowMs = now.getTime();
  const sentAt = now.toISOString();
  let createdReminders = 0;
  let emailedReminders = 0;

  for (const booking of bookings) {
    // Older confirmed bookings predate the tenancy clock: backfill from the
    // last update so they still get a countdown and reminders.
    const startAt = booking.tenancy_start_at ?? booking.updated_at;
    const endAt =
      booking.tenancy_end_at ?? addMonths(startAt, booking.months);
    if (!booking.tenancy_start_at || !booking.tenancy_end_at) {
      await db.query(
        `UPDATE bookings
            SET tenancy_start_at = COALESCE(tenancy_start_at, $1),
                tenancy_end_at = COALESCE(tenancy_end_at, $2)
          WHERE id = $3`,
        [startAt, endAt, booking.id],
      );
    }

    let schedule: ScheduledRentReminder[];
    try {
      schedule = rentReminderSchedule(startAt, endAt);
    } catch {
      continue;
    }

    const quarterlyRentMinor = computeQuote({
      baseMonthlyRentMinor: booking.monthly_rent_minor,
      months: RENT_REMINDER_INTERVAL_MONTHS,
    }).tenantRentTotalMinor;

    for (const reminder of schedule) {
      if (Date.parse(reminder.dueAt) > nowMs) break;

      const periodMonths = reminder.index * RENT_REMINDER_INTERVAL_MONTHS;
      const remaining = formatTimeRemaining(
        timeRemaining(reminder.dueAt, endAt),
      );
      const where = booking.room_location
        ? ` (${booking.room_location})`
        : "";
      const title = `Rent reminder · ${booking.room_title}`;
      const body =
        `Hi ${firstName(booking.tenant_name)}, your ${periodMonths}-month ` +
        `rent check-in for ${booking.room_title}${where} is due. ` +
        `Quarterly rent: ${ghs(quarterlyRentMinor)}. ` +
        `${remaining} left on your ${booking.months}-month tenancy.`;

      const reminderId = `${booking.id}:rent:${reminder.index}`;
      const notificationId = `${booking.id}:notification:rent:${reminder.index}`;

      const inserted = await db.query<{ id: string }>(
        `WITH reminder AS (
           INSERT INTO rent_reminders
             (id, booking_id, period_index, due_at, sent_at)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (booking_id, period_index) DO NOTHING
           RETURNING id
         )
         INSERT INTO notifications
           (id, user_id, type, title, body, booking_id, read_at, created_at)
         SELECT $6::text, $7::text, 'rent_reminder', $8::text, $9::text,
                $10::text, NULL, $11::text
           FROM reminder
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [
          reminderId,
          booking.id,
          reminder.index,
          reminder.dueAt,
          sentAt,
          notificationId,
          booking.tenant_id,
          title,
          body,
          booking.id,
          sentAt,
        ],
      );

      if (inserted.length === 0) continue;
      createdReminders += 1;

      if (await deliverEmail({ to: booking.tenant_email, subject: title, text: body })) {
        emailedReminders += 1;
      }
    }
  }

  return {
    checkedBookings: bookings.length,
    createdReminders,
    emailedReminders,
  };
}
