import type { DatabaseSync } from "node:sqlite";
import type {
  BookingRecord,
  BookingStore,
  RoomAvailability,
} from "@/lib/core/booking";
import type { BookingState, RoomState } from "@/lib/core/workflows";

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
  };
}

/**
 * SQLite-backed {@link BookingStore}. All writes are synchronous, and the
 * critical double-booking guard is a single conditional UPDATE — atomic even
 * with concurrent requests (SQLite serialises writers).
 */
export class SqliteBookingStore implements BookingStore {
  constructor(private readonly db: DatabaseSync) {}

  getRoom(roomId: string): RoomAvailability | undefined {
    const row = this.db
      .prepare(
        `SELECT state, held_by_booking_id, hold_expires_at
           FROM rooms WHERE id = ?`,
      )
      .get(roomId) as Row | undefined;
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

  tryHold(roomId: string, bookingId: string, expiresAt: string): boolean {
    const result = this.db
      .prepare(
        `UPDATE rooms
            SET state = 'on_request',
                held_by_booking_id = ?,
                hold_expires_at = ?
          WHERE id = ? AND state = 'available'`,
      )
      .run(bookingId, expiresAt, roomId);
    return Number(result.changes) === 1;
  }

  releaseRoom(roomId: string, bookingId: string): void {
    this.db
      .prepare(
        `UPDATE rooms
            SET state = 'available',
                held_by_booking_id = NULL,
                hold_expires_at = NULL
          WHERE id = ?
            AND held_by_booking_id = ?
            AND state IN ('on_request', 'reserved')`,
      )
      .run(roomId, bookingId);
  }

  reserveRoom(roomId: string, bookingId: string): void {
    this.requireHeld(roomId, bookingId);
    this.db
      .prepare(
        `UPDATE rooms
            SET state = 'reserved', hold_expires_at = NULL
          WHERE id = ? AND held_by_booking_id = ?`,
      )
      .run(roomId, bookingId);
  }

  confirmRoom(roomId: string, bookingId: string): void {
    this.requireHeld(roomId, bookingId);
    this.db
      .prepare(
        `UPDATE rooms
            SET state = 'booked', hold_expires_at = NULL
          WHERE id = ? AND held_by_booking_id = ?`,
      )
      .run(roomId, bookingId);
  }

  saveBooking(booking: BookingRecord): void {
    this.db
      .prepare(
        `INSERT INTO bookings
           (id, room_id, tenant_id, landlord_id, months, state,
            requested_at, hold_expires_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           room_id = excluded.room_id,
           tenant_id = excluded.tenant_id,
           landlord_id = excluded.landlord_id,
           months = excluded.months,
           state = excluded.state,
           requested_at = excluded.requested_at,
           hold_expires_at = excluded.hold_expires_at,
           updated_at = excluded.updated_at`,
      )
      .run(
        booking.id,
        booking.roomId,
        booking.tenantId,
        booking.landlordId,
        booking.months,
        booking.state,
        booking.requestedAt,
        booking.holdExpiresAt,
        booking.updatedAt,
      );
  }

  getBooking(bookingId: string): BookingRecord | undefined {
    const row = this.db
      .prepare("SELECT * FROM bookings WHERE id = ?")
      .get(bookingId) as Row | undefined;
    return row ? rowToBooking(row) : undefined;
  }

  listBookings(): BookingRecord[] {
    const rows = this.db
      .prepare("SELECT * FROM bookings")
      .all() as Row[];
    return rows.map(rowToBooking);
  }

  private requireHeld(roomId: string, bookingId: string): void {
    const room = this.getRoom(roomId);
    if (!room || room.heldBy !== bookingId) {
      throw new Error(`room ${roomId} is not held by booking ${bookingId}`);
    }
  }
}
