import type { BookingRecord } from "@/lib/core/booking";
import type { Agreement } from "@/lib/core/agreements";
import type {
  PaymentEvent,
  PaymentEventType,
  PaymentMethod,
} from "@/lib/core/payments";
import type { BookingState, PaymentState } from "@/lib/core/workflows";
import type { Db } from "./client";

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
         b.tenancy_start_at, b.tenancy_end_at,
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
    tenancyStartAt:
      row.tenancy_start_at === null || row.tenancy_start_at === undefined
        ? null
        : String(row.tenancy_start_at),
    tenancyEndAt:
      row.tenancy_end_at === null || row.tenancy_end_at === undefined
        ? null
        : String(row.tenancy_end_at),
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

export async function listBookingsForUser(
  db: Db,
  userId: string,
): Promise<BookingView[]> {
  const rows = await db.query<Row>(
    `${BOOKING_VIEW_SELECT}
      WHERE b.tenant_id = $1 OR b.landlord_id = $1
      ORDER BY b.requested_at DESC, b.id`,
    [userId],
  );
  return rows.map(rowToBookingView);
}

export async function getBookingView(
  db: Db,
  bookingId: string,
): Promise<BookingView | undefined> {
  const rows = await db.query<Row>(
    `${BOOKING_VIEW_SELECT} WHERE b.id = $1`,
    [bookingId],
  );
  return rows[0] ? rowToBookingView(rows[0]) : undefined;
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

export async function createPayment(
  db: Db,
  payment: PaymentRecord,
): Promise<void> {
  await db.query(
    `INSERT INTO payments
       (id, booking_id, method, state, amount_minor, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      payment.id,
      payment.bookingId,
      payment.method,
      payment.state,
      payment.amountMinor,
      payment.createdAt,
      payment.updatedAt,
    ],
  );
}

export async function updatePaymentState(
  db: Db,
  paymentId: string,
  state: PaymentState,
  updatedAt: string,
): Promise<void> {
  await db.query(
    "UPDATE payments SET state = $1, updated_at = $2 WHERE id = $3",
    [state, updatedAt, paymentId],
  );
}

export async function getLatestPayment(
  db: Db,
  bookingId: string,
): Promise<PaymentRecord | undefined> {
  const rows = await db.query<Row>(
    `SELECT * FROM payments WHERE booking_id = $1
      ORDER BY created_at DESC LIMIT 1`,
    [bookingId],
  );
  const row = rows[0];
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

export async function recordPaymentEvent(
  db: Db,
  event: PaymentEvent,
): Promise<void> {
  await db.query(
    `INSERT INTO payment_events (event_id, payment_id, type, occurred_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (event_id) DO NOTHING`,
    [event.id, event.paymentId, event.type, event.occurredAt],
  );
}

export async function listPaymentEventIds(
  db: Db,
  paymentId: string,
): Promise<string[]> {
  const rows = await db.query<Row>(
    "SELECT event_id FROM payment_events WHERE payment_id = $1",
    [paymentId],
  );
  return rows.map((row) => String(row.event_id));
}

/* -------------------------------------------------------------------------- */
/* Agreements                                                                 */
/* -------------------------------------------------------------------------- */

export async function saveAgreement(
  db: Db,
  agreement: Agreement,
): Promise<void> {
  const now = new Date().toISOString();
  await db.query(
    `INSERT INTO agreements
       (id, booking_id, state, content, content_hash, signatures, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (id) DO UPDATE SET
       state = excluded.state,
       content = excluded.content,
       content_hash = excluded.content_hash,
       signatures = excluded.signatures,
       updated_at = excluded.updated_at`,
    [
      agreement.id,
      agreement.bookingId,
      agreement.state,
      JSON.stringify(agreement.content),
      agreement.contentHash,
      JSON.stringify(agreement.signatures),
      now,
      now,
    ],
  );
}

export async function getAgreementByBooking(
  db: Db,
  bookingId: string,
): Promise<Agreement | undefined> {
  const rows = await db.query<Row>(
    "SELECT * FROM agreements WHERE booking_id = $1",
    [bookingId],
  );
  const row = rows[0];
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
