import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { DatabaseSync } from "node:sqlite";
import {
  ForbiddenError,
  RoomUnavailableError,
} from "@/lib/core/booking";
import type { StoredUser } from "@/lib/core/auth";
import { openDatabase } from "@/lib/server/db/client";
import {
  getAgreementByBooking,
  getLatestPayment,
} from "@/lib/server/db/bookings-repo";
import { getRoom } from "@/lib/server/db/rooms";
import { SqliteUserStore } from "@/lib/server/db/sqlite-user-store";
import {
  acceptBooking,
  cancelBooking,
  payBooking,
  rejectBooking,
  requestBooking,
} from "@/lib/server/bookings/service";

let db: DatabaseSync;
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
  await new SqliteUserStore(db).create(tenant);
}

beforeEach(async () => {
  db = openDatabase(":memory:", { seed: true });
  await seedTenant();
});

describe("booking service", () => {
  it("runs the full request -> accept -> pay -> confirm flow", () => {
    const room = getRoom(db, "kumasi-modern-apartment");
    expect(room).toBeDefined();

    const requested = requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: room!.id,
      months: 12,
    });
    expect(requested.state).toBe("requested");
    expect(getRoom(db, room!.id)?.state).toBe("on_request");

    // The tenant cannot accept their own request.
    expect(() =>
      acceptBooking(db, {
        actorId: tenantId,
        role: "tenant",
        bookingId: requested.id,
      }),
    ).toThrow(ForbiddenError);

    const accepted = acceptBooking(db, {
      actorId: room!.landlordId,
      role: "landlord",
      bookingId: requested.id,
    });
    expect(accepted.state).toBe("agreement_pending");
    expect(accepted.landlordId).toBe(room!.landlordId);
    expect(getRoom(db, room!.id)?.state).toBe("reserved");

    const agreement = getAgreementByBooking(db, requested.id);
    expect(agreement?.state).toBe("approved");
    expect(agreement?.signatures).toHaveLength(1);

    // Only the tenant can pay.
    expect(() =>
      payBooking(db, {
        actorId: room!.landlordId,
        role: "landlord",
        bookingId: requested.id,
        method: "momo",
      }),
    ).toThrow(ForbiddenError);

    const paid = payBooking(db, {
      actorId: tenantId,
      role: "tenant",
      bookingId: requested.id,
      method: "momo",
    });
    expect(paid.state).toBe("confirmed");
    expect(paid.paymentState).toBe("held");
    expect(getRoom(db, room!.id)?.state).toBe("booked");

    const payment = getLatestPayment(db, requested.id);
    expect(payment?.state).toBe("held");
    expect(payment?.amountMinor).toBeGreaterThan(0);

    const finalAgreement = getAgreementByBooking(db, requested.id);
    expect(finalAgreement?.state).toBe("finalized");
    expect(finalAgreement?.signatures).toHaveLength(2);

    // Paying again is idempotent.
    const replay = payBooking(db, {
      actorId: tenantId,
      role: "tenant",
      bookingId: requested.id,
      method: "momo",
    });
    expect(replay.state).toBe("confirmed");
  });

  it("blocks double-booking an unavailable room", () => {
    const room = getRoom(db, "east-legon-family-home")!;
    requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: room.id,
      months: 12,
    });

    expect(() =>
      requestBooking(db, {
        actorId: tenantId,
        role: "tenant",
        roomId: room.id,
        months: 12,
      }),
    ).toThrow(RoomUnavailableError);
  });

  it("releases the room when a request is cancelled or rejected", () => {
    const cancelRoom = getRoom(db, "tema-townhouse")!;
    const cancelRequest = requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: cancelRoom.id,
      months: 6,
    });
    const cancelled = cancelBooking(db, {
      actorId: tenantId,
      role: "tenant",
      bookingId: cancelRequest.id,
    });
    expect(cancelled.state).toBe("cancelled");
    expect(getRoom(db, cancelRoom.id)?.state).toBe("available");

    const rejectRoom = getRoom(db, "accra-studio")!;
    const rejectRequest = requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: rejectRoom.id,
      months: 12,
    });
    const rejected = rejectBooking(db, {
      actorId: rejectRoom.landlordId,
      role: "landlord",
      bookingId: rejectRequest.id,
    });
    expect(rejected.state).toBe("rejected");
    expect(getRoom(db, rejectRoom.id)?.state).toBe("available");
  });

  it("refuses payment before the landlord accepts", () => {
    const room = getRoom(db, "asokwa-duplex")!;
    const requested = requestBooking(db, {
      actorId: tenantId,
      role: "tenant",
      roomId: room.id,
      months: 12,
    });

    expect(() =>
      payBooking(db, {
        actorId: tenantId,
        role: "tenant",
        bookingId: requested.id,
        method: "bank",
      }),
    ).toThrow(/not ready for payment/);
  });
});
