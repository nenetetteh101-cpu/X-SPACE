import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  BookingNotFoundError,
  BookingService,
  ForbiddenError,
  RoomUnavailableError,
  type BookingRecord,
} from "@/lib/core/booking";
import {
  approveAgreement,
  createAgreement,
  sendAgreement,
  signAgreement,
  type Agreement,
} from "@/lib/core/agreements";
import {
  ProcessedEventStore,
  processPaymentEvent,
  type PaymentEvent,
  type PaymentMethod,
} from "@/lib/core/payments";
import { computeQuote } from "@/lib/core/pricing";
import { can, type Role } from "@/lib/core/rbac";
import type { PaymentState } from "@/lib/core/workflows";
import {
  getAgreementByBooking,
  saveAgreement,
  type BookingView,
  createPayment,
  getBookingView,
  getLatestPayment,
  listPaymentEventIds,
  recordPaymentEvent,
  updatePaymentState,
} from "@/lib/server/db/bookings-repo";
import { getRoom } from "@/lib/server/db/rooms";
import { SqliteBookingStore } from "@/lib/server/db/sqlite-booking-store";

const SIMULATED_PAYMENT_EVENTS = [
  "payment.pending",
  "payment.succeeded",
  "escrow.held",
] as const;

function newBookingService(db: DatabaseSync): BookingService {
  return new BookingService(new SqliteBookingStore(db));
}

function assertAllowed(role: Role, action: Parameters<typeof can>[1], message: string): void {
  if (!can(role, action)) throw new ForbiddenError(message);
}

function buildLandlordAgreement(
  db: DatabaseSync,
  booking: BookingRecord,
): Agreement {
  const room = getRoom(db, booking.roomId);
  const content = {
    bookingId: booking.id,
    roomId: booking.roomId,
    roomTitle: room?.title ?? "",
    location: room?.location ?? "",
    months: booking.months,
    monthlyRentMinor: room?.monthlyRentMinor ?? 0,
    tenantId: booking.tenantId,
    landlordId: booking.landlordId,
    generatedAt: new Date().toISOString(),
  };

  let agreement = createAgreement({
    id: randomUUID(),
    bookingId: booking.id,
    content,
  });
  agreement = sendAgreement(agreement);
  agreement = approveAgreement(agreement);
  return signAgreement(agreement, {
    party: "landlord",
    signerId: booking.landlordId,
    evidence: `accept:${booking.id}`,
  });
}

export interface ActorContext {
  actorId: string;
  role: Role;
}

/** Tenant requests a room: atomically holds it so it cannot be double-booked. */
export function requestBooking(
  db: DatabaseSync,
  input: ActorContext & { roomId: string; months: number },
): BookingRecord {
  assertAllowed(
    input.role,
    "booking:request",
    "Only tenant accounts can request a booking.",
  );

  const room = getRoom(db, input.roomId);
  if (!room || room.state !== "available") {
    throw new RoomUnavailableError(input.roomId);
  }
  if (room.landlordId === input.actorId) {
    throw new ForbiddenError("You cannot book your own room.");
  }

  return newBookingService(db).request({
    roomId: input.roomId,
    tenantId: input.actorId,
    landlordId: room.landlordId,
    months: input.months,
  });
}

/** Landlord accepts the request; a tenancy agreement draft is prepared. */
export function acceptBooking(
  db: DatabaseSync,
  input: ActorContext & { bookingId: string },
): BookingView {
  assertAllowed(
    input.role,
    "booking:accept",
    "Only the landlord can accept this booking.",
  );

  const service = newBookingService(db);
  service.accept(input.bookingId, input.actorId);
  const booking = service.sendAgreement(input.bookingId);

  if (!getAgreementByBooking(db, input.bookingId)) {
    saveAgreement(db, buildLandlordAgreement(db, booking));
  }

  const view = getBookingView(db, input.bookingId);
  if (!view) throw new BookingNotFoundError(input.bookingId);
  return view;
}

export function rejectBooking(
  db: DatabaseSync,
  input: ActorContext & { bookingId: string },
): BookingView {
  assertAllowed(
    input.role,
    "booking:reject",
    "Only the landlord can reject this booking.",
  );
  const service = newBookingService(db);
  service.reject(input.bookingId, input.actorId);
  return requireView(db, input.bookingId);
}

export function cancelBooking(
  db: DatabaseSync,
  input: ActorContext & { bookingId: string },
): BookingView {
  assertAllowed(
    input.role,
    "booking:cancel",
    "You cannot cancel this booking.",
  );
  const service = newBookingService(db);
  service.cancel(input.bookingId, input.actorId);
  return requireView(db, input.bookingId);
}

/**
 * Simulated tenant payment. Runs the real payment state machine
 * (`initiated -> pending -> succeeded -> held`), finalises the agreement and
 * confirms the booking. No real money moves — see `BACKEND.md`.
 */
export function payBooking(
  db: DatabaseSync,
  input: ActorContext & {
    bookingId: string;
    method?: PaymentMethod;
  },
): BookingView {
  assertAllowed(
    input.role,
    "payment:initiate",
    "Only tenant accounts can pay for a booking.",
  );

  const store = new SqliteBookingStore(db);
  const service = newBookingService(db);
  const booking = store.getBooking(input.bookingId);
  if (!booking) throw new BookingNotFoundError(input.bookingId);
  if (booking.tenantId !== input.actorId) {
    throw new ForbiddenError("Only the tenant can pay for this booking.");
  }

  // Idempotent: already-paid bookings are returned unchanged.
  if (
    booking.state === "confirmed" ||
    booking.state === "active" ||
    booking.state === "completed"
  ) {
    return requireView(db, input.bookingId);
  }

  const room = getRoom(db, booking.roomId);
  if (!room) throw new RoomUnavailableError(booking.roomId);

  // Walk the booking through the agreement step to payment.
  let current = booking;
  if (current.state === "agreement_pending") {
    current = service.markSigned(input.bookingId);
  }
  if (current.state === "signed") {
    current = service.awaitPayment(input.bookingId);
  }
  if (current.state !== "payment_pending") {
    throw new Error(
      `booking ${input.bookingId} is not ready for payment (state: ${current.state})`,
    );
  }

  const quote = computeQuote({
    baseMonthlyRentMinor: room.monthlyRentMinor,
    months: booking.months,
  });
  const method: PaymentMethod = input.method ?? "momo";
  const paymentId = randomUUID();
  const now = new Date().toISOString();

  createPayment(db, {
    id: paymentId,
    bookingId: booking.id,
    method,
    state: "initiated",
    amountMinor: quote.upfrontDueMinor,
    createdAt: now,
    updatedAt: now,
  });

  const seen = new ProcessedEventStore();
  for (const id of listPaymentEventIds(db, paymentId)) seen.add(id);

  let state: PaymentState = "initiated";
  for (const type of SIMULATED_PAYMENT_EVENTS) {
    const event: PaymentEvent = {
      id: `${paymentId}:${type}`,
      paymentId,
      type,
      occurredAt: new Date().toISOString(),
    };
    const result = processPaymentEvent(state, event, seen);
    state = result.state;
    if (result.applied) {
      recordPaymentEvent(db, event);
      updatePaymentState(db, paymentId, state, new Date().toISOString());
    }
  }

  // Finalise the agreement once the tenant has paid (landlord signed on accept).
  const agreement = getAgreementByBooking(db, booking.id);
  if (agreement && agreement.state === "approved") {
    const signed = signAgreement(agreement, {
      party: "tenant",
      signerId: booking.tenantId,
      evidence: `payment:${paymentId}`,
    });
    saveAgreement(db, signed);
  }

  service.confirm(booking.id);
  return requireView(db, booking.id);
}

export function bookingPaymentState(
  db: DatabaseSync,
  bookingId: string,
): PaymentState | null {
  return getLatestPayment(db, bookingId)?.state ?? null;
}

function requireView(db: DatabaseSync, bookingId: string): BookingView {
  const view = getBookingView(db, bookingId);
  if (!view) throw new BookingNotFoundError(bookingId);
  return view;
}
