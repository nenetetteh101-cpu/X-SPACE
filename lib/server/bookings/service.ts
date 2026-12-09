import { randomUUID } from "node:crypto";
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
import type { Db } from "@/lib/server/db/client";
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
import { PgBookingStore } from "@/lib/server/db/pg-booking-store";
import { getRoom } from "@/lib/server/db/rooms";

const SIMULATED_PAYMENT_EVENTS = [
  "payment.pending",
  "payment.succeeded",
  "escrow.held",
] as const;

function newBookingService(db: Db): BookingService {
  return new BookingService(new PgBookingStore(db));
}

function assertAllowed(role: Role, action: Parameters<typeof can>[1], message: string): void {
  if (!can(role, action)) throw new ForbiddenError(message);
}

async function buildLandlordAgreement(
  db: Db,
  booking: BookingRecord,
): Promise<Agreement> {
  const room = await getRoom(db, booking.roomId);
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
export async function requestBooking(
  db: Db,
  input: ActorContext & { roomId: string; months: number },
): Promise<BookingRecord> {
  assertAllowed(
    input.role,
    "booking:request",
    "Only tenant accounts can request a booking.",
  );

  const room = await getRoom(db, input.roomId);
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
export async function acceptBooking(
  db: Db,
  input: ActorContext & { bookingId: string },
): Promise<BookingView> {
  assertAllowed(
    input.role,
    "booking:accept",
    "Only the landlord can accept this booking.",
  );

  const service = newBookingService(db);
  await service.accept(input.bookingId, input.actorId);
  const booking = await service.sendAgreement(input.bookingId);

  if (!(await getAgreementByBooking(db, input.bookingId))) {
    await saveAgreement(db, await buildLandlordAgreement(db, booking));
  }

  const view = await getBookingView(db, input.bookingId);
  if (!view) throw new BookingNotFoundError(input.bookingId);
  return view;
}

export async function rejectBooking(
  db: Db,
  input: ActorContext & { bookingId: string },
): Promise<BookingView> {
  assertAllowed(
    input.role,
    "booking:reject",
    "Only the landlord can reject this booking.",
  );
  const service = newBookingService(db);
  await service.reject(input.bookingId, input.actorId);
  return requireView(db, input.bookingId);
}

export async function cancelBooking(
  db: Db,
  input: ActorContext & { bookingId: string },
): Promise<BookingView> {
  assertAllowed(
    input.role,
    "booking:cancel",
    "You cannot cancel this booking.",
  );
  const service = newBookingService(db);
  await service.cancel(input.bookingId, input.actorId);
  return requireView(db, input.bookingId);
}

/**
 * Simulated tenant payment. Runs the real payment state machine
 * (`initiated -> pending -> succeeded -> held`), finalises the agreement and
 * confirms the booking. No real money moves — see `BACKEND.md`.
 */
export async function payBooking(
  db: Db,
  input: ActorContext & {
    bookingId: string;
    method?: PaymentMethod;
  },
): Promise<BookingView> {
  assertAllowed(
    input.role,
    "payment:initiate",
    "Only tenant accounts can pay for a booking.",
  );

  const store = new PgBookingStore(db);
  const service = newBookingService(db);
  const booking = await store.getBooking(input.bookingId);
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

  const room = await getRoom(db, booking.roomId);
  if (!room) throw new RoomUnavailableError(booking.roomId);

  // Walk the booking through the agreement step to payment.
  let current = booking;
  if (current.state === "agreement_pending") {
    current = await service.markSigned(input.bookingId);
  }
  if (current.state === "signed") {
    current = await service.awaitPayment(input.bookingId);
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

  await createPayment(db, {
    id: paymentId,
    bookingId: booking.id,
    method,
    state: "initiated",
    amountMinor: quote.upfrontDueMinor,
    createdAt: now,
    updatedAt: now,
  });

  const seen = new ProcessedEventStore();
  for (const id of await listPaymentEventIds(db, paymentId)) seen.add(id);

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
      await recordPaymentEvent(db, event);
      await updatePaymentState(db, paymentId, state, new Date().toISOString());
    }
  }

  // Finalise the agreement once the tenant has paid (landlord signed on accept).
  const agreement = await getAgreementByBooking(db, booking.id);
  if (agreement && agreement.state === "approved") {
    const signed = signAgreement(agreement, {
      party: "tenant",
      signerId: booking.tenantId,
      evidence: `payment:${paymentId}`,
    });
    await saveAgreement(db, signed);
  }

  await service.confirm(booking.id);
  return requireView(db, booking.id);
}

export async function bookingPaymentState(
  db: Db,
  bookingId: string,
): Promise<PaymentState | null> {
  return (await getLatestPayment(db, bookingId))?.state ?? null;
}

async function requireView(db: Db, bookingId: string): Promise<BookingView> {
  const view = await getBookingView(db, bookingId);
  if (!view) throw new BookingNotFoundError(bookingId);
  return view;
}
