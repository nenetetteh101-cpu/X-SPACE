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
  it("holds the room on request", async () => {
    const { store, service } = setup();
    const booking = await request(service);
    expect(booking.state).toBe("requested");
    expect((await store.getRoom("room-1"))?.state).toBe("on_request");
    expect((await store.getRoom("room-1"))?.heldBy).toBe(booking.id);
  });

  it("prevents a second tenant from holding the same room", async () => {
    const { store, service } = setup();
    await request(service, "tenant-1");
    await expect(request(service, "tenant-2")).rejects.toThrow(
      RoomUnavailableError,
    );
    expect(await store.listBookings()).toHaveLength(1);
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
    expect(await store.listBookings()).toHaveLength(1);
    expect((await store.getRoom("room-1"))?.state).toBe("on_request");
  });

  it("only allows the landlord to accept", async () => {
    const { service } = setup();
    const booking = await request(service);
    await expect(service.accept(booking.id, "tenant-1")).rejects.toThrow(
      ForbiddenError,
    );
    expect((await service.accept(booking.id, "landlord-1")).state).toBe(
      "accepted",
    );
  });

  it("reserves the room on accept and books it on confirm", async () => {
    const { store, service } = setup();
    let booking = await request(service);
    booking = await service.accept(booking.id, "landlord-1");
    expect((await store.getRoom("room-1"))?.state).toBe("reserved");

    booking = await service.sendAgreement(booking.id);
    booking = await service.markSigned(booking.id);
    booking = await service.awaitPayment(booking.id);
    booking = await service.confirm(booking.id);

    expect(booking.state).toBe("confirmed");
    expect((await store.getRoom("room-1"))?.state).toBe("booked");
    expect(booking.tenancyStartAt).toBe("2026-01-01T09:00:00.000Z");
    expect(booking.tenancyEndAt).toBe("2027-01-01T09:00:00.000Z");
  });

  it("releases the room when a request is rejected", async () => {
    const { store, service } = setup();
    const booking = await request(service);
    await service.reject(booking.id, "landlord-1");
    expect((await store.getRoom("room-1"))?.state).toBe("available");
  });

  it("releases the room when cancelled by the tenant", async () => {
    const { store, service } = setup();
    const booking = await request(service);
    expect((await service.cancel(booking.id, "tenant-1")).state).toBe(
      "cancelled",
    );
    expect((await store.getRoom("room-1"))?.state).toBe("available");
  });

  it("expires stale holds and frees the room", async () => {
    const { store, clock, service } = setup({ ttl: 60_000 });
    const booking = await request(service);
    clock.advance(60_001);

    const expired = await service.expireHolds();
    expect(expired).toHaveLength(1);
    expect(expired[0].id).toBe(booking.id);
    expect(expired[0].state).toBe("expired");
    expect((await store.getRoom("room-1"))?.state).toBe("available");

    // The freed room can be requested again.
    expect((await request(service, "tenant-2")).state).toBe("requested");
  });

  it("refuses acceptance after the hold has expired", async () => {
    const { clock, service } = setup({ ttl: 60_000 });
    const booking = await request(service);
    clock.advance(60_001);
    await expect(service.accept(booking.id, "landlord-1")).rejects.toThrow(
      BookingExpiredError,
    );
  });

  it("validates the rental term", async () => {
    const { service } = setup();
    await expect(
      service.request({
        roomId: "room-1",
        tenantId: "t",
        landlordId: "l",
        months: 0,
      }),
    ).rejects.toThrow(RangeError);
  });
});
