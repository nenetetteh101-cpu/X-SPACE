import type { DatabaseSync } from "node:sqlite";
import type { BookingRecord } from "@/lib/core/booking";
import type { Agreement } from "@/lib/core/agreements";
import type {
  PaymentEvent,
  PaymentEventType,
  PaymentMethod,
} from "@/lib/core/payments";
import type { BookingState, PaymentState } from "@/lib/core/workflows";

type Row = Record<string, unknown>;

export interface BookingView extends BookingRecord {
  roomTitle: string;
  roomLocation: string;
  roomImageUrl: string;
  roomMonthlyRentMinor: number;
  tenantName: string;
  landlordName: string;
  paymentState: PaymentState | null;
}

const BOOKING_VIEW_SELECT = `
  SELECT b.id, b.room_id, b.tenant_id, b.landlord_id, b.months, b.state,
         b.requested_at, b.hold_expires_at, b.updated_at,
         r.title AS room_title, r.location AS room_location,
         r.image_url AS room_image_url,
         r.monthly_rent_minor AS room_monthly_rent_minor,
         tu.name AS tenant_name, lu.name AS landlord_name,
         (SELECT p.state FROM payments p
           WHERE p.booking_id = b.id
           ORDER BY p.created_at DESC LIMIT 1) AS payment_state
    FROM bookings b
    JOIN rooms r ON r.id = b.room_id
    JOIN users tu ON tu.id = b.tenant_id
    JOIN users lu ON lu.id = b.landlord_id
`;

function rowToBookingView(row: Row): BookingView {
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
    roomTitle: String(row.room_title),
    roomLocation: String(row.room_location),
    roomImageUrl: String(row.room_image_url),
    roomMonthlyRentMinor: Number(row.room_monthly_rent_minor),
    tenantName: String(row.tenant_name),
    landlordName: String(row.landlord_name),
    paymentState:
      row.payment_state === null || row.payment_state === undefined
        ? null
        : (String(row.payment_state) as PaymentState),
  };
}

export function listBookingsForUser(
  db: DatabaseSync,
  userId: string,
): BookingView[] {
  const rows = db
    .prepare(
      `${BOOKING_VIEW_SELECT}
        WHERE b.tenant_id = ? OR b.landlord_id = ?
        ORDER BY b.requested_at DESC, b.id`,
    )
    .all(userId, userId) as Row[];
  return rows.map(rowToBookingView);
}

export function getBookingView(
  db: DatabaseSync,
  bookingId: string,
): BookingView | undefined {
  const row = db
    .prepare(`${BOOKING_VIEW_SELECT} WHERE b.id = ?`)
    .get(bookingId) as Row | undefined;
  return row ? rowToBookingView(row) : undefined;
}

/* -------------------------------------------------------------------------- */
/* Payments                                                                   */
/* -------------------------------------------------------------------------- */

export interface PaymentRecord {
  id: string;
  bookingId: string;
  method: PaymentMethod;
  state: PaymentState;
  amountMinor: number;
  createdAt: string;
  updatedAt: string;
}

export function createPayment(
  db: DatabaseSync,
  payment: PaymentRecord,
): void {
  db.prepare(
    `INSERT INTO payments
       (id, booking_id, method, state, amount_minor, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    payment.id,
    payment.bookingId,
    payment.method,
    payment.state,
    payment.amountMinor,
    payment.createdAt,
    payment.updatedAt,
  );
}

export function updatePaymentState(
  db: DatabaseSync,
  paymentId: string,
  state: PaymentState,
  updatedAt: string,
): void {
  db.prepare("UPDATE payments SET state = ?, updated_at = ? WHERE id = ?").run(
    state,
    updatedAt,
    paymentId,
  );
}

export function getLatestPayment(
  db: DatabaseSync,
  bookingId: string,
): PaymentRecord | undefined {
  const row = db
    .prepare(
      `SELECT * FROM payments WHERE booking_id = ?
        ORDER BY created_at DESC LIMIT 1`,
    )
    .get(bookingId) as Row | undefined;
  if (!row) return undefined;
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    method: String(row.method) as PaymentMethod,
    state: String(row.state) as PaymentState,
    amountMinor: Number(row.amount_minor),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function recordPaymentEvent(
  db: DatabaseSync,
  event: PaymentEvent,
): void {
  db.prepare(
    `INSERT OR IGNORE INTO payment_events (event_id, payment_id, type, occurred_at)
     VALUES (?, ?, ?, ?)`,
  ).run(event.id, event.paymentId, event.type, event.occurredAt);
}

export function listPaymentEventIds(
  db: DatabaseSync,
  paymentId: string,
): string[] {
  const rows = db
    .prepare("SELECT event_id FROM payment_events WHERE payment_id = ?")
    .all(paymentId) as Row[];
  return rows.map((row) => String(row.event_id));
}

/* -------------------------------------------------------------------------- */
/* Agreements                                                                 */
/* -------------------------------------------------------------------------- */

export function saveAgreement(db: DatabaseSync, agreement: Agreement): void {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO agreements
       (id, booking_id, state, content, content_hash, signatures, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       state = excluded.state,
       content = excluded.content,
       content_hash = excluded.content_hash,
       signatures = excluded.signatures,
       updated_at = excluded.updated_at`,
  ).run(
    agreement.id,
    agreement.bookingId,
    agreement.state,
    JSON.stringify(agreement.content),
    agreement.contentHash,
    JSON.stringify(agreement.signatures),
    now,
    now,
  );
}

export function getAgreementByBooking(
  db: DatabaseSync,
  bookingId: string,
): Agreement | undefined {
  const row = db
    .prepare("SELECT * FROM agreements WHERE booking_id = ?")
    .get(bookingId) as Row | undefined;
  if (!row) return undefined;
  return {
    id: String(row.id),
    bookingId: String(row.booking_id),
    state: String(row.state) as Agreement["state"],
    content: JSON.parse(String(row.content)) as Agreement["content"],
    contentHash: String(row.content_hash),
    signatures: JSON.parse(String(row.signatures)) as Agreement["signatures"],
  };
}

/** Type-only re-export used by callers that persist provider event types. */
export type { PaymentEventType };
