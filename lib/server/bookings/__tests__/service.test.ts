import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ForbiddenError,
  RoomUnavailableError,
} from "@/lib/core/booking";
import type { StoredUser } from "@/lib/core/auth";
import {
  getAgreementByBooking,
  getLatestPayment,
} from "@/lib/server/db/bookings-repo";
import { PgUserStore } from "@/lib/server/db/pg-user-store";
import { getRoom } from "@/lib/server/db/rooms";
import { openTestDatabase, type TestDb } from "@/lib/server/db/testing";
import {
  acceptBooking,
  cancelBooking,
  payBooking,
  rejectBooking,
  requestBooking,
} from "@/lib/server/bookings/service";

let db: TestDb;
let tenantId: string;

async function seedTenant(): Promise<void> {
  tenantId = randomUUID();
  const tenant: StoredUser = {
    id: tenantId,
    email: "tenant@test.local",
    name: "Test Tenant",
    role: "tenant",
    passwordHash: null,
    createdAt: new Date().toISOString(),
  };
  await new PgUserStore(db).create(tenant);
}

beforeEach(async () => {
  db = await openTestDatabase({ seed: true });
  await seedTenant();
});

describe("booking service", () => {
  it("runs the full request -> accept -> pay -> confirm flow", async () => {
    const room = await getRoom(db, "kumasi-modern-apartment");
    expect(room).toBeDefined();

    const requested = await requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: room!.id,
      months: 12,
    });
    expect(requested.state).toBe("requested");
    expect((await getRoom(db, room!.id))?.state).toBe("on_request");

    // The tenant cannot accept their own request.
    await expect(
      acceptBooking(db, {
        actorId: tenantId,
        role: "tenant",
        bookingId: requested.id,
      }),
    ).rejects.toThrow(ForbiddenError);

    const accepted = await acceptBooking(db, {
      actorId: room!.landlordId,
      role: "landlord",
      bookingId: requested.id,
    });
    expect(accepted.state).toBe("agreement_pending");
    expect(accepted.landlordId).toBe(room!.landlordId);
    expect((await getRoom(db, room!.id))?.state).toBe("reserved");

    const agreement = await getAgreementByBooking(db, requested.id);
    expect(agreement?.state).toBe("approved");
    expect(agreement?.signatures).toHaveLength(1);

    // Only the tenant can pay.
    await expect(
      payBooking(db, {
        actorId: room!.landlordId,
        role: "landlord",
        bookingId: requested.id,
        method: "momo",
      }),
    ).rejects.toThrow(ForbiddenError);

    const paid = await payBooking(db, {
      actorId: tenantId,
      role: "tenant",
      bookingId: requested.id,
      method: "momo",
    });
    expect(paid.state).toBe("confirmed");
    expect(paid.paymentState).toBe("held");
    expect((await getRoom(db, room!.id))?.state).toBe("booked");
    expect(paid.tenancyStartAt).toBeTruthy();
    expect(paid.tenancyEndAt).toBeTruthy();
    expect(Date.parse(paid.tenancyEndAt!)).toBeGreaterThan(
      Date.parse(paid.tenancyStartAt!),
    );

    const payment = await getLatestPayment(db, requested.id);
    expect(payment?.state).toBe("held");
    expect(payment?.amountMinor).toBeGreaterThan(0);

    const finalAgreement = await getAgreementByBooking(db, requested.id);
    expect(finalAgreement?.state).toBe("finalized");
    expect(finalAgreement?.signatures).toHaveLength(2);

    // Paying again is idempotent.
    const replay = await payBooking(db, {
      actorId: tenantId,
      role: "tenant",
      bookingId: requested.id,
      method: "momo",
    });
    expect(replay.state).toBe("confirmed");
  });

  it("blocks double-booking an unavailable room", async () => {
    const room = (await getRoom(db, "east-legon-family-home"))!;
    await requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: room.id,
      months: 12,
    });

    await expect(
      requestBooking(db, {
        actorId: tenantId,
        role: "tenant",
        roomId: room.id,
        months: 12,
      }),
    ).rejects.toThrow(RoomUnavailableError);
  });

  it("releases the room when a request is cancelled or rejected", async () => {
    const cancelRoom = (await getRoom(db, "tema-townhouse"))!;
    const cancelRequest = await requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: cancelRoom.id,
      months: 6,
    });
    const cancelled = await cancelBooking(db, {
      actorId: tenantId,
      role: "tenant",
      bookingId: cancelRequest.id,
    });
    expect(cancelled.state).toBe("cancelled");
    expect((await getRoom(db, cancelRoom.id))?.state).toBe("available");

    const rejectRoom = (await getRoom(db, "accra-studio"))!;
    const rejectRequest = await requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: rejectRoom.id,
      months: 12,
    });
    const rejected = await rejectBooking(db, {
      actorId: rejectRoom.landlordId,
      role: "landlord",
      bookingId: rejectRequest.id,
    });
    expect(rejected.state).toBe("rejected");
    expect((await getRoom(db, rejectRoom.id))?.state).toBe("available");
  });

  it("refuses payment before the landlord accepts", async () => {
    const room = (await getRoom(db, "asokwa-duplex"))!;
    const requested = await requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: room.id,
      months: 12,
    });

    await expect(
      payBooking(db, {
        actorId: tenantId,
        role: "tenant",
        bookingId: requested.id,
        method: "bank",
      }),
    ).rejects.toThrow(/not ready for payment/);
  });
});
