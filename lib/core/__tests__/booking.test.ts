import { describe, expect, it } from "vitest";
import {
  BookingExpiredError,
  BookingService,
  ForbiddenError,
  InMemoryBookingStore,
  RoomUnavailableError,
  type Clock,
} from "../booking";

class MutableClock implements Clock {
  private current: Date;
  constructor(iso: string) {
    this.current = new Date(iso);
  }
  now(): Date {
    return new Date(this.current);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

function setup(options?: { ttl?: number; start?: string }) {
  const store = new InMemoryBookingStore([{ id: "room-1" }]);
  const clock = new MutableClock(options?.start ?? "2026-01-01T09:00:00.000Z");
  const service = new BookingService(store, {
    holdTtlMs: options?.ttl ?? 15 * 60 * 1000,
    clock,
  });
  return { store, clock, service };
}

const request = (service: BookingService, tenantId = "tenant-1") =>
  service.request({ roomId: "room-1", tenantId, landlordId: "landlord-1", months: 12 });

describe("booking service", () => {
  it("holds the room on request", () => {
    const { store, service } = setup();
    const booking = request(service);
    expect(booking.state).toBe("requested");
    expect(store.getRoom("room-1")?.state).toBe("on_request");
    expect(store.getRoom("room-1")?.heldBy).toBe(booking.id);
  });

  it("prevents a second tenant from holding the same room", () => {
    const { store, service } = setup();
    request(service, "tenant-1");
    expect(() => request(service, "tenant-2")).toThrow(RoomUnavailableError);
    expect(store.listBookings()).toHaveLength(1);
  });

  it("prevents double-booking under concurrent requests", async () => {
    const { store, service } = setup();
    const attempts = Array.from({ length: 8 }, (_, i) =>
      Promise.resolve().then(() => request(service, `tenant-${i}`)),
    );
    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(7);
    expect(store.listBookings()).toHaveLength(1);
    expect(store.getRoom("room-1")?.state).toBe("on_request");
  });

  it("only allows the landlord to accept", () => {
    const { service } = setup();
    const booking = request(service);
    expect(() => service.accept(booking.id, "tenant-1")).toThrow(ForbiddenError);
    expect(service.accept(booking.id, "landlord-1").state).toBe("accepted");
  });

  it("reserves the room on accept and books it on confirm", () => {
    const { store, service } = setup();
    let booking = request(service);
    booking = service.accept(booking.id, "landlord-1");
    expect(store.getRoom("room-1")?.state).toBe("reserved");

    booking = service.sendAgreement(booking.id);
    booking = service.markSigned(booking.id);
    booking = service.awaitPayment(booking.id);
    booking = service.confirm(booking.id);

    expect(booking.state).toBe("confirmed");
    expect(store.getRoom("room-1")?.state).toBe("booked");
  });

  it("releases the room when a request is rejected", () => {
    const { store, service } = setup();
    const booking = request(service);
    service.reject(booking.id, "landlord-1");
    expect(store.getRoom("room-1")?.state).toBe("available");
  });

  it("releases the room when cancelled by the tenant", () => {
    const { store, service } = setup();
    const booking = request(service);
    expect(service.cancel(booking.id, "tenant-1").state).toBe("cancelled");
    expect(store.getRoom("room-1")?.state).toBe("available");
  });

  it("expires stale holds and frees the room", () => {
    const { store, clock, service } = setup({ ttl: 60_000 });
    const booking = request(service);
    clock.advance(60_001);

    const expired = service.expireHolds();
    expect(expired).toHaveLength(1);
    expect(expired[0].id).toBe(booking.id);
    expect(expired[0].state).toBe("expired");
    expect(store.getRoom("room-1")?.state).toBe("available");

    // The freed room can be requested again.
    expect(request(service, "tenant-2").state).toBe("requested");
  });

  it("refuses acceptance after the hold has expired", () => {
    const { clock, service } = setup({ ttl: 60_000 });
    const booking = request(service);
    clock.advance(60_001);
    expect(() => service.accept(booking.id, "landlord-1")).toThrow(
      BookingExpiredError,
    );
  });

  it("validates the rental term", () => {
    const { service } = setup();
    expect(() =>
      service.request({ roomId: "room-1", tenantId: "t", landlordId: "l", months: 0 }),
    ).toThrow(RangeError);
  });
});
