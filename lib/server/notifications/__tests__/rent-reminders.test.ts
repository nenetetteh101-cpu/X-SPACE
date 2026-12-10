import { describe, expect, it } from "vitest";
import { PgBookingStore } from "@/lib/server/db/pg-booking-store";
import {
  countUnreadNotifications,
  listNotificationsForUser,
  markAllNotificationsRead,
} from "@/lib/server/db/notifications-repo";
import { openTestDatabase } from "@/lib/server/db/testing";
import { sendDueRentReminders } from "@/lib/server/notifications/rent-reminders";

const TENANT = "tenant-reminders";
const BOOKING = "booking-reminders";
const START = "2026-01-10T00:00:00.000Z";
const END = "2027-01-10T00:00:00.000Z";

async function setupBooking(options: { withTenancy?: boolean } = {}) {
  const db = await openTestDatabase({ seed: true });
  await db.query(
    `INSERT INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES ($1, $2, $3, 'tenant', NULL, NULL, NULL, $4)`,
    [TENANT, "tenant@reminders.local", "Akosua Mensah", START],
  );

  const store = new PgBookingStore(db);
  await store.saveBooking({
    id: BOOKING,
    roomId: "kumasi-modern-apartment",
    tenantId: TENANT,
    landlordId: "seed-landlord-ama",
    months: 12,
    state: "confirmed",
    requestedAt: START,
    holdExpiresAt: START,
    updatedAt: START,
    tenancyStartAt: options.withTenancy === false ? null : START,
    tenancyEndAt: options.withTenancy === false ? null : END,
  });

  return { db, store };
}

describe("rent reminders", () => {
  it("sends the 3/6/9-month reminders once each and marks them unread", async () => {
    const { db } = await setupBooking();

    const first = await sendDueRentReminders(db, new Date("2026-04-10T00:00:00.000Z"));
    expect(first.createdReminders).toBe(1);
    expect(first.checkedBookings).toBe(1);

    const notifications = await listNotificationsForUser(db, TENANT);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].type).toBe("rent_reminder");
    expect(notifications[0].body).toContain("3-month rent check-in");
    expect(notifications[0].body).toContain("Quarterly rent:");
    expect(notifications[0].body).toContain("9 months left");
    expect(await countUnreadNotifications(db, TENANT)).toBe(1);

    // Re-running on the same day is idempotent.
    const replay = await sendDueRentReminders(
      db,
      new Date("2026-04-10T12:00:00.000Z"),
    );
    expect(replay.createdReminders).toBe(0);
    expect(await listNotificationsForUser(db, TENANT)).toHaveLength(1);

    const second = await sendDueRentReminders(db, new Date("2026-07-10T00:00:00.000Z"));
    expect(second.createdReminders).toBe(1);
    expect(await listNotificationsForUser(db, TENANT)).toHaveLength(2);

    const third = await sendDueRentReminders(db, new Date("2026-10-10T00:00:00.000Z"));
    expect(third.createdReminders).toBe(1);
    expect(await listNotificationsForUser(db, TENANT)).toHaveLength(3);

    // A reminder due exactly at the tenancy end is not sent.
    const atEnd = await sendDueRentReminders(
      db,
      new Date("2027-01-10T00:00:00.000Z"),
    );
    expect(atEnd.createdReminders).toBe(0);
    expect(await listNotificationsForUser(db, TENANT)).toHaveLength(3);

    await markAllNotificationsRead(db, TENANT, "2027-01-11T00:00:00.000Z");
    expect(await countUnreadNotifications(db, TENANT)).toBe(0);

    await db.close();
  });

  it("backfills tenancy dates on bookings confirmed before the clock existed", async () => {
    const { db, store } = await setupBooking({ withTenancy: false });

    const result = await sendDueRentReminders(
      db,
      new Date("2026-04-10T00:00:00.000Z"),
    );
    expect(result.createdReminders).toBe(1);

    const booking = await store.getBooking(BOOKING);
    expect(booking?.tenancyStartAt).toBe(START);
    expect(booking?.tenancyEndAt).toBe(END);

    await db.close();
  });
});
