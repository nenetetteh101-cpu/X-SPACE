import type {
  BookingRecord,
  BookingStore,
  RoomAvailability,
} from "@/lib/core/booking";
import type { BookingState, RoomState } from "@/lib/core/workflows";
import type { Db } from "./client";

type Row = Record<string, unknown>;

function rowToBooking(row: Row): BookingRecord {
  return {
    id: String(row.id),
    roomId: String(row.room_id),
    tenantId: String(row.tenant_id),
    landlordId: String(row.landlord_id),
    months: Number(row.months),
    state: String(row.state) as BookingState,
    requestedAt: String(row.requested_at),
    holdExpiresAt: String(row.hold_expires_at),
    updatedAt: String(row.updated_at),
    tenancyStartAt:
      row.tenancy_start_at === null || row.tenancy_start_at === undefined
        ? null
        : String(row.tenancy_start_at),
    tenancyEndAt:
      row.tenancy_end_at === null || row.tenancy_end_at === undefined
        ? null
        : String(row.tenancy_end_at),
  };
}

/**
 * Postgres-backed {@link BookingStore}. The critical double-booking guard is a
 * single conditional UPDATE ... RETURNING, which is atomic even with concurrent
 * requests across serverless instances.
 */
export class PgBookingStore implements BookingStore {
  constructor(private readonly db: Db) {}

  async getRoom(roomId: string): Promise<RoomAvailability | undefined> {
    const rows = await this.db.query<Row>(
      `SELECT state, held_by_booking_id, hold_expires_at
         FROM rooms WHERE id = $1`,
      [roomId],
    );
    const row = rows[0];
    if (!row) return undefined;
    return {
      state: String(row.state) as RoomState,
      heldBy:
        row.held_by_booking_id === null || row.held_by_booking_id === undefined
          ? undefined
          : String(row.held_by_booking_id),
      holdExpiresAt:
        row.hold_expires_at === null || row.hold_expires_at === undefined
          ? undefined
          : String(row.hold_expires_at),
    };
  }

  async tryHold(
    roomId: string,
    bookingId: string,
    expiresAt: string,
  ): Promise<boolean> {
    const rows = await this.db.query<{ id: string }>(
      `UPDATE rooms
          SET state = 'on_request',
              held_by_booking_id = $1,
              hold_expires_at = $2
        WHERE id = $3 AND state = 'available'
        RETURNING id`,
      [bookingId, expiresAt, roomId],
    );
    return rows.length === 1;
  }

  async releaseRoom(roomId: string, bookingId: string): Promise<void> {
    await this.db.query(
      `UPDATE rooms
          SET state = 'available',
              held_by_booking_id = NULL,
              hold_expires_at = NULL
        WHERE id = $1
          AND held_by_booking_id = $2
          AND state IN ('on_request', 'reserved')`,
      [roomId, bookingId],
    );
  }

  async reserveRoom(roomId: string, bookingId: string): Promise<void> {
    await this.requireHeld(roomId, bookingId);
    await this.db.query(
      `UPDATE rooms
          SET state = 'reserved', hold_expires_at = NULL
        WHERE id = $1 AND held_by_booking_id = $2`,
      [roomId, bookingId],
    );
  }

  async confirmRoom(roomId: string, bookingId: string): Promise<void> {
    await this.requireHeld(roomId, bookingId);
    await this.db.query(
      `UPDATE rooms
          SET state = 'booked', hold_expires_at = NULL
        WHERE id = $1 AND held_by_booking_id = $2`,
      [roomId, bookingId],
    );
  }

  async saveBooking(booking: BookingRecord): Promise<void> {
    await this.db.query(
      `INSERT INTO bookings
         (id, room_id, tenant_id, landlord_id, months, state,
          requested_at, hold_expires_at, updated_at,
          tenancy_start_at, tenancy_end_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (id) DO UPDATE SET
         room_id = excluded.room_id,
         tenant_id = excluded.tenant_id,
         landlord_id = excluded.landlord_id,
         months = excluded.months,
         state = excluded.state,
         requested_at = excluded.requested_at,
         hold_expires_at = excluded.hold_expires_at,
         updated_at = excluded.updated_at,
         tenancy_start_at = excluded.tenancy_start_at,
         tenancy_end_at = excluded.tenancy_end_at`,
      [
        booking.id,
        booking.roomId,
        booking.tenantId,
        booking.landlordId,
        booking.months,
        booking.state,
        booking.requestedAt,
        booking.holdExpiresAt,
        booking.updatedAt,
        booking.tenancyStartAt ?? null,
        booking.tenancyEndAt ?? null,
      ],
    );
  }

  async getBooking(bookingId: string): Promise<BookingRecord | undefined> {
    const rows = await this.db.query<Row>(
      "SELECT * FROM bookings WHERE id = $1",
      [bookingId],
    );
    return rows[0] ? rowToBooking(rows[0]) : undefined;
  }

  async listBookings(): Promise<BookingRecord[]> {
    const rows = await this.db.query<Row>("SELECT * FROM bookings");
    return rows.map(rowToBooking);
  }

  private async requireHeld(roomId: string, bookingId: string): Promise<void> {
    const room = await this.getRoom(roomId);
    if (!room || room.heldBy !== bookingId) {
      throw new Error(`room ${roomId} is not held by booking ${bookingId}`);
    }
  }
}
