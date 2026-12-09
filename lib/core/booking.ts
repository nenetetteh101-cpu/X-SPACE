import { randomUUID } from "node:crypto";
import {
  bookingMachine,
  type BookingState,
  type RoomState,
} from "./workflows";

export class RoomUnavailableError extends Error {
  constructor(roomId: string) {
    super(`room ${roomId} is not available`);
    this.name = "RoomUnavailableError";
  }
}

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class BookingExpiredError extends Error {
  constructor(bookingId: string) {
    super(`booking ${bookingId} has expired`);
    this.name = "BookingExpiredError";
  }
}

export class BookingNotFoundError extends Error {
  constructor(bookingId: string) {
    super(`booking ${bookingId} not found`);
    this.name = "BookingNotFoundError";
  }
}

export interface BookingRecord {
  id: string;
  roomId: string;
  tenantId: string;
  landlordId: string;
  months: number;
  state: BookingState;
  requestedAt: string;
  holdExpiresAt: string;
  updatedAt: string;
}

export interface RoomAvailability {
  state: RoomState;
  heldBy?: string;
  holdExpiresAt?: string;
}

/**
 * Persistence boundary. `tryHold` MUST be atomic in the real adapter
 * (e.g. `UPDATE rooms SET state='on_request' WHERE id=$1 AND state='available'`).
 */
export interface BookingStore {
  getRoom(roomId: string): RoomAvailability | undefined;
  tryHold(roomId: string, bookingId: string, expiresAt: string): boolean;
  releaseRoom(roomId: string, bookingId: string): void;
  reserveRoom(roomId: string, bookingId: string): void;
  confirmRoom(roomId: string, bookingId: string): void;
  saveBooking(booking: BookingRecord): void;
  getBooking(bookingId: string): BookingRecord | undefined;
  listBookings(): BookingRecord[];
}

/**
 * Synchronous in-memory store. Methods complete without awaiting, so each call
 * is atomic under the JS event loop — the same guarantee the SQL adapter must
 * provide. Used for tests and local demos.
 */
export class InMemoryBookingStore implements BookingStore {
  private readonly rooms = new Map<string, RoomAvailability>();
  private readonly bookings = new Map<string, BookingRecord>();

  constructor(rooms: Array<{ id: string; state?: RoomState }> = []) {
    for (const room of rooms) {
      this.rooms.set(room.id, { state: room.state ?? "available" });
    }
  }

  getRoom(roomId: string): RoomAvailability | undefined {
    return this.rooms.get(roomId);
  }

  tryHold(roomId: string, bookingId: string, expiresAt: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room || room.state !== "available") return false;
    room.state = "on_request";
    room.heldBy = bookingId;
    room.holdExpiresAt = expiresAt;
    return true;
  }

  releaseRoom(roomId: string, bookingId: string): void {
    const room = this.rooms.get(roomId);
    if (!room || room.heldBy !== bookingId) return;
    if (room.state !== "on_request" && room.state !== "reserved") return;
    room.state = "available";
    delete room.heldBy;
    delete room.holdExpiresAt;
  }

  reserveRoom(roomId: string, bookingId: string): void {
    const room = this.requireHeld(roomId, bookingId);
    room.state = "reserved";
    delete room.holdExpiresAt;
  }

  confirmRoom(roomId: string, bookingId: string): void {
    const room = this.requireHeld(roomId, bookingId);
    room.state = "booked";
    delete room.holdExpiresAt;
  }

  saveBooking(booking: BookingRecord): void {
    this.bookings.set(booking.id, booking);
  }

  getBooking(bookingId: string): BookingRecord | undefined {
    return this.bookings.get(bookingId);
  }

  listBookings(): BookingRecord[] {
    return [...this.bookings.values()];
  }

  private requireHeld(roomId: string, bookingId: string): RoomAvailability {
    const room = this.rooms.get(roomId);
    if (!room || room.heldBy !== bookingId) {
      throw new Error(`room ${roomId} is not held by booking ${bookingId}`);
    }
    return room;
  }
}

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export interface BookingServiceOptions {
  holdTtlMs?: number;
  clock?: Clock;
}

const DEFAULT_HOLD_TTL_MS = 15 * 60 * 1000;

export class BookingService {
  private readonly holdTtlMs: number;
  private readonly clock: Clock;

  constructor(
    private readonly store: BookingStore,
    options: BookingServiceOptions = {},
  ) {
    this.holdTtlMs = options.holdTtlMs ?? DEFAULT_HOLD_TTL_MS;
    this.clock = options.clock ?? systemClock;
  }

  /** Tenant requests a room; atomically holds it to prevent double-booking. */
  request(input: {
    roomId: string;
    tenantId: string;
    landlordId: string;
    months: number;
  }): BookingRecord {
    if (!Number.isInteger(input.months) || input.months <= 0) {
      throw new RangeError("months must be a positive integer");
    }
    if (!this.store.getRoom(input.roomId)) {
      throw new RoomUnavailableError(input.roomId);
    }

    const now = this.clock.now();
    const id = randomUUID();
    const expiresAt = new Date(now.getTime() + this.holdTtlMs).toISOString();

    if (!this.store.tryHold(input.roomId, id, expiresAt)) {
      throw new RoomUnavailableError(input.roomId);
    }

    const booking: BookingRecord = {
      id,
      roomId: input.roomId,
      tenantId: input.tenantId,
      landlordId: input.landlordId,
      months: input.months,
      state: "requested",
      requestedAt: now.toISOString(),
      holdExpiresAt: expiresAt,
      updatedAt: now.toISOString(),
    };
    this.store.saveBooking(booking);
    return booking;
  }

  /** Landlord accepts the request; room becomes reserved. */
  accept(bookingId: string, actorId: string): BookingRecord {
    const booking = this.require(bookingId);
    if (actorId !== booking.landlordId) {
      throw new ForbiddenError("only the landlord can accept this booking");
    }
    this.assertNotExpired(booking);
    return this.update(booking, "accepted", () =>
      this.store.reserveRoom(booking.roomId, booking.id),
    );
  }

  reject(bookingId: string, actorId: string): BookingRecord {
    const booking = this.require(bookingId);
    if (actorId !== booking.landlordId) {
      throw new ForbiddenError("only the landlord can reject this booking");
    }
    return this.update(booking, "rejected", () =>
      this.store.releaseRoom(booking.roomId, booking.id),
    );
  }

  cancel(bookingId: string, actorId: string): BookingRecord {
    const booking = this.require(bookingId);
    if (actorId !== booking.tenantId && actorId !== booking.landlordId) {
      throw new ForbiddenError("only the tenant or landlord can cancel");
    }
    return this.update(booking, "cancelled", () =>
      this.store.releaseRoom(booking.roomId, booking.id),
    );
  }

  sendAgreement(bookingId: string): BookingRecord {
    const booking = this.require(bookingId);
    return this.update(booking, "agreement_pending");
  }

  markSigned(bookingId: string): BookingRecord {
    const booking = this.require(bookingId);
    return this.update(booking, "signed");
  }

  awaitPayment(bookingId: string): BookingRecord {
    const booking = this.require(bookingId);
    return this.update(booking, "payment_pending");
  }

  /** Payment confirmed: booking confirmed and room booked. */
  confirm(bookingId: string): BookingRecord {
    const booking = this.require(bookingId);
    return this.update(booking, "confirmed", () =>
      this.store.confirmRoom(booking.roomId, booking.id),
    );
  }

  activate(bookingId: string): BookingRecord {
    const booking = this.require(bookingId);
    return this.update(booking, "active");
  }

  complete(bookingId: string): BookingRecord {
    const booking = this.require(bookingId);
    return this.update(booking, "completed");
  }

  /** Release holds that passed their expiry and mark those bookings expired. */
  expireHolds(now: Date = this.clock.now()): BookingRecord[] {
    const expired: BookingRecord[] = [];
    for (const booking of this.store.listBookings()) {
      if (
        (booking.state === "requested" || booking.state === "accepted") &&
        Date.parse(booking.holdExpiresAt) <= now.getTime()
      ) {
        this.store.releaseRoom(booking.roomId, booking.id);
        const updated: BookingRecord = {
          ...booking,
          state: bookingMachine.transition(booking.state, "expired"),
          updatedAt: now.toISOString(),
        };
        this.store.saveBooking(updated);
        expired.push(updated);
      }
    }
    return expired;
  }

  private require(bookingId: string): BookingRecord {
    const booking = this.store.getBooking(bookingId);
    if (!booking) throw new BookingNotFoundError(bookingId);
    return booking;
  }

  private assertNotExpired(booking: BookingRecord): void {
    if (Date.parse(booking.holdExpiresAt) > this.clock.now().getTime()) {
      return;
    }
    this.store.releaseRoom(booking.roomId, booking.id);
    this.store.saveBooking({
      ...booking,
      state: bookingMachine.transition(booking.state, "expired"),
      updatedAt: this.clock.now().toISOString(),
    });
    throw new BookingExpiredError(booking.id);
  }

  private update(
    booking: BookingRecord,
    to: BookingState,
    sideEffect?: () => void,
  ): BookingRecord {
    const nextState = bookingMachine.transition(booking.state, to);
    sideEffect?.();
    const updated: BookingRecord = {
      ...booking,
      state: nextState,
      updatedAt: this.clock.now().toISOString(),
    };
    this.store.saveBooking(updated);
    return updated;
  }
}
