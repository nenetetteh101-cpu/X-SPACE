import { randomUUID } from "node:crypto";
import { addMonths } from "./dates";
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
  /** Set when payment confirms the tenancy. Null before confirmation. */
  tenancyStartAt?: string | null;
  /** Derived from the start plus `months`; drives the countdown and reminders. */
  tenancyEndAt?: string | null;
}

export interface RoomAvailability {
  state: RoomState;
  heldBy?: string;
  holdExpiresAt?: string;
}

/**
 * Persistence boundary. `tryHold` MUST be atomic in the real adapter
 * (e.g. `UPDATE rooms SET state='on_request' WHERE id=$1 AND state='available'`).
 * The adapter is async because production runs on Neon Postgres.
 */
export interface BookingStore {
  getRoom(roomId: string): Promise<RoomAvailability | undefined>;
  tryHold(roomId: string, bookingId: string, expiresAt: string): Promise<boolean>;
  releaseRoom(roomId: string, bookingId: string): Promise<void>;
  reserveRoom(roomId: string, bookingId: string): Promise<void>;
  confirmRoom(roomId: string, bookingId: string): Promise<void>;
  saveBooking(booking: BookingRecord): Promise<void>;
  getBooking(bookingId: string): Promise<BookingRecord | undefined>;
  listBookings(): Promise<BookingRecord[]>;
}

/**
 * In-memory store. Each method resolves without yielding to the event loop
 * beyond its own microtask, and `tryHold` checks-and-sets synchronously inside
 * the method body — so concurrent `request()` calls still cannot double-book.
 * Used for tests and local demos.
 */
export class InMemoryBookingStore implements BookingStore {
  private readonly rooms = new Map<string, RoomAvailability>();
  private readonly bookings = new Map<string, BookingRecord>();

  constructor(rooms: Array<{ id: string; state?: RoomState }> = []) {
    for (const room of rooms) {
      this.rooms.set(room.id, { state: room.state ?? "available" });
    }
  }

  async getRoom(roomId: string): Promise<RoomAvailability | undefined> {
    return this.rooms.get(roomId);
  }

  async tryHold(
    roomId: string,
    bookingId: string,
    expiresAt: string,
  ): Promise<boolean> {
    const room = this.rooms.get(roomId);
    if (!room || room.state !== "available") return false;
    room.state = "on_request";
    room.heldBy = bookingId;
    room.holdExpiresAt = expiresAt;
    return true;
  }

  async releaseRoom(roomId: string, bookingId: string): Promise<void> {
    const room = this.rooms.get(roomId);
    if (!room || room.heldBy !== bookingId) return;
    if (room.state !== "on_request" && room.state !== "reserved") return;
    room.state = "available";
    delete room.heldBy;
    delete room.holdExpiresAt;
  }

  async reserveRoom(roomId: string, bookingId: string): Promise<void> {
    const room = this.requireHeld(roomId, bookingId);
    room.state = "reserved";
    delete room.holdExpiresAt;
  }

  async confirmRoom(roomId: string, bookingId: string): Promise<void> {
    const room = this.requireHeld(roomId, bookingId);
    room.state = "booked";
    delete room.holdExpiresAt;
  }

  async saveBooking(booking: BookingRecord): Promise<void> {
    this.bookings.set(booking.id, booking);
  }

  async getBooking(bookingId: string): Promise<BookingRecord | undefined> {
    return this.bookings.get(bookingId);
  }

  async listBookings(): Promise<BookingRecord[]> {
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
  async request(input: {
    roomId: string;
    tenantId: string;
    landlordId: string;
    months: number;
  }): Promise<BookingRecord> {
    if (!Number.isInteger(input.months) || input.months <= 0) {
      throw new RangeError("months must be a positive integer");
    }
    if (!(await this.store.getRoom(input.roomId))) {
      throw new RoomUnavailableError(input.roomId);
    }

    const now = this.clock.now();
    const id = randomUUID();
    const expiresAt = new Date(now.getTime() + this.holdTtlMs).toISOString();

    if (!(await this.store.tryHold(input.roomId, id, expiresAt))) {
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
    await this.store.saveBooking(booking);
    return booking;
  }

  /** Landlord accepts the request; room becomes reserved. */
  async accept(bookingId: string, actorId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    if (actorId !== booking.landlordId) {
      throw new ForbiddenError("only the landlord can accept this booking");
    }
    await this.assertNotExpired(booking);
    return this.update(booking, "accepted", () =>
      this.store.reserveRoom(booking.roomId, booking.id),
    );
  }

  async reject(bookingId: string, actorId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    if (actorId !== booking.landlordId) {
      throw new ForbiddenError("only the landlord can reject this booking");
    }
    return this.update(booking, "rejected", () =>
      this.store.releaseRoom(booking.roomId, booking.id),
    );
  }

  async cancel(bookingId: string, actorId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    if (actorId !== booking.tenantId && actorId !== booking.landlordId) {
      throw new ForbiddenError("only the tenant or landlord can cancel");
    }
    return this.update(booking, "cancelled", () =>
      this.store.releaseRoom(booking.roomId, booking.id),
    );
  }

  async sendAgreement(bookingId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    return this.update(booking, "agreement_pending");
  }

  async markSigned(bookingId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    return this.update(booking, "signed");
  }

  async awaitPayment(bookingId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    return this.update(booking, "payment_pending");
  }

  /**
   * Payment confirmed: booking confirmed and room booked. The tenancy clock
   * starts now, so the countdown and three-month reminders have firm dates.
   * Existing dates are preserved for idempotent replays.
   */
  async confirm(bookingId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    const now = this.clock.now();
    const startAt = booking.tenancyStartAt ?? now.toISOString();
    const endAt = booking.tenancyEndAt ?? addMonths(startAt, booking.months);
    return this.update(
      booking,
      "confirmed",
      () => this.store.confirmRoom(booking.roomId, booking.id),
      { tenancyStartAt: startAt, tenancyEndAt: endAt },
    );
  }

  async activate(bookingId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    return this.update(booking, "active");
  }

  async complete(bookingId: string): Promise<BookingRecord> {
    const booking = await this.require(bookingId);
    return this.update(booking, "completed");
  }

  /** Release holds that passed their expiry and mark those bookings expired. */
  async expireHolds(now: Date = this.clock.now()): Promise<BookingRecord[]> {
    const expired: BookingRecord[] = [];
    for (const booking of await this.store.listBookings()) {
      if (
        (booking.state === "requested" || booking.state === "accepted") &&
        Date.parse(booking.holdExpiresAt) <= now.getTime()
      ) {
        await this.store.releaseRoom(booking.roomId, booking.id);
        const updated: BookingRecord = {
          ...booking,
          state: bookingMachine.transition(booking.state, "expired"),
          updatedAt: now.toISOString(),
        };
        await this.store.saveBooking(updated);
        expired.push(updated);
      }
    }
    return expired;
  }

  private async require(bookingId: string): Promise<BookingRecord> {
    const booking = await this.store.getBooking(bookingId);
    if (!booking) throw new BookingNotFoundError(bookingId);
    return booking;
  }

  private async assertNotExpired(booking: BookingRecord): Promise<void> {
    if (Date.parse(booking.holdExpiresAt) > this.clock.now().getTime()) {
      return;
    }
    await this.store.releaseRoom(booking.roomId, booking.id);
    await this.store.saveBooking({
      ...booking,
      state: bookingMachine.transition(booking.state, "expired"),
      updatedAt: this.clock.now().toISOString(),
    });
    throw new BookingExpiredError(booking.id);
  }

  private async update(
    booking: BookingRecord,
    to: BookingState,
    sideEffect?: () => Promise<void>,
    patch: Partial<BookingRecord> = {},
  ): Promise<BookingRecord> {
    const nextState = bookingMachine.transition(booking.state, to);
    if (sideEffect) await sideEffect();
    const updated: BookingRecord = {
      ...booking,
      ...patch,
      state: nextState,
      updatedAt: this.clock.now().toISOString(),
    };
    await this.store.saveBooking(updated);
    return updated;
  }
}
