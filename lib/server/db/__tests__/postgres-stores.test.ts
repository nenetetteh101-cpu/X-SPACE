import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { StoredUser } from "@/lib/core/auth";
import { PgBookingStore } from "@/lib/server/db/pg-booking-store";
import { PgUserStore } from "@/lib/server/db/pg-user-store";
import {
  listRooms,
  getRoom,
  roomToHomeListing,
  searchRooms,
} from "@/lib/server/db/rooms";
import { SCHEMA_SQL } from "@/lib/server/db/schema";
import { openTestDatabase, type TestDb } from "@/lib/server/db/testing";

function now(): string {
  return new Date().toISOString();
}

async function insertLandlordAndRooms(db: TestDb): Promise<void> {
  const at = now();
  await db.query(
    `INSERT INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES ($1, $2, $3, 'landlord', NULL, NULL, $4, $5)`,
    ["ll-1", "ll@test.local", "Landlord One", "XPLD-2026-000001", at],
  );

  await db.query(
    `INSERT INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES ($1, $2, $3, 'tenant', NULL, NULL, NULL, $4)`,
    ["tenant-1", "tenant1@test.local", "Tenant One", at],
  );

  for (const [id, title] of [
    ["room-1", "Room One"],
    ["room-2", "Room Two"],
    ["room-3", "Room Three"],
  ]) {
    await db.query(
      `INSERT INTO rooms
         (id, landlord_id, title, description, category, location, region,
          image_url, image_alt, monthly_rent_minor, beds, baths, state, created_at)
       VALUES ($1, 'll-1', $2, 'desc', 'Apartment', 'Accra', 'Greater Accra',
          'https://example.test/room.jpg', 'alt text', 100000, 2, 1, 'available', $3)`,
      [id, title, at],
    );
  }
}

function sampleUser(overrides: Partial<StoredUser> = {}): StoredUser {
  return {
    id: "user-1",
    email: "ama@example.com",
    name: "Ama Mensah",
    role: "tenant",
    passwordHash: "hash",
    createdAt: now(),
    ...overrides,
  };
}

describe("PgUserStore", () => {
  it("creates, finds (case-insensitively), links and updates users", async () => {
    const db = await openTestDatabase({ seed: false });
    const store = new PgUserStore(db);

    await store.create(sampleUser());
    expect((await store.findById("user-1"))?.email).toBe("ama@example.com");
    expect((await store.findByEmail("AMA@Example.com"))?.id).toBe("user-1");

    await store.update(sampleUser({ googleSub: "google-123", name: "Ama O." }));
    const linked = await store.findByGoogleSub("google-123");
    expect(linked?.name).toBe("Ama O.");

    await expect(store.create(sampleUser({ id: "user-2" }))).rejects.toThrow();
    await db.close();
  });
});

describe("PgBookingStore", () => {
  it("holds, reserves and confirms a room atomically", async () => {
    const db = await openTestDatabase({ seed: false });
    await insertLandlordAndRooms(db);
    const store = new PgBookingStore(db);
    const expires = new Date(Date.now() + 60_000).toISOString();

    expect((await store.getRoom("room-1"))?.state).toBe("available");
    expect(await store.tryHold("room-1", "b1", expires)).toBe(true);
    expect((await store.getRoom("room-1"))?.state).toBe("on_request");
    expect((await store.getRoom("room-1"))?.heldBy).toBe("b1");
    // Second booking cannot take the hold.
    expect(await store.tryHold("room-1", "b2", expires)).toBe(false);

    await store.reserveRoom("room-1", "b1");
    expect((await store.getRoom("room-1"))?.state).toBe("reserved");

    await store.confirmRoom("room-1", "b1");
    expect((await store.getRoom("room-1"))?.state).toBe("booked");

    await db.close();
  });

  it("releases a hold back to available", async () => {
    const db = await openTestDatabase({ seed: false });
    await insertLandlordAndRooms(db);
    const store = new PgBookingStore(db);
    const expires = new Date(Date.now() + 60_000).toISOString();

    expect(await store.tryHold("room-2", "b9", expires)).toBe(true);
    await store.releaseRoom("room-2", "b9");
    expect((await store.getRoom("room-2"))?.state).toBe("available");
    expect((await store.getRoom("room-2"))?.heldBy).toBeUndefined();

    await db.close();
  });

  it("persists and reads bookings", async () => {
    const db = await openTestDatabase({ seed: false });
    await insertLandlordAndRooms(db);
    const store = new PgBookingStore(db);
    const at = now();

    await store.saveBooking({
      id: "b1",
      roomId: "room-3",
      tenantId: "tenant-1",
      landlordId: "ll-1",
      months: 12,
      state: "requested",
      requestedAt: at,
      holdExpiresAt: at,
      updatedAt: at,
    });
    expect((await store.getBooking("b1"))?.state).toBe("requested");

    await store.saveBooking({
      id: "b1",
      roomId: "room-3",
      tenantId: "tenant-1",
      landlordId: "ll-1",
      months: 12,
      state: "accepted",
      requestedAt: at,
      holdExpiresAt: at,
      updatedAt: at,
    });
    expect((await store.getBooking("b1"))?.state).toBe("accepted");
    expect(await store.listBookings()).toHaveLength(1);

    await db.close();
  });
});

describe("schema", () => {
  it("keeps db/schema.sql in sync with the bundled schema", () => {
    const onDisk = readFileSync(
      join(process.cwd(), "db", "schema.sql"),
      "utf8",
    ).trim();
    expect(onDisk).toBe(SCHEMA_SQL);
  });
});

describe("rooms repository", () => {
  it("lists seeded rooms and maps them to home-card listings", async () => {
    const db = await openTestDatabase({ seed: true });

    const rooms = await listRooms(db);
    expect(rooms.length).toBe(8);
    expect((await getRoom(db, "kumasi-modern-apartment"))?.landlordName).toBe(
      "Ama Mensah",
    );

    const listing = roomToHomeListing(rooms[0]);
    expect(listing.id).toBe(rooms[0].id);
    expect(listing.price).toMatch(/^GH₵[\d,]+(\.\d{2})? \/ mo$/);
    expect(listing.listed).toMatch(/today|yesterday|ago/);
    expect(listing.landlord).toBeTruthy();

    await db.close();
  });

  it("searches available inventory by area, budget, bedrooms and category", async () => {
    const db = await openTestDatabase({ seed: true });

    const inAccra = await searchRooms(db, {
      onlyAvailable: true,
      location: "Accra",
    });
    expect(inAccra.map((room) => room.id)).toEqual(
      expect.arrayContaining(["accra-studio", "east-legon-family-home"]),
    );

    const cheap = await searchRooms(db, {
      onlyAvailable: true,
      maxMonthlyRentMinor: 105_000,
    });
    expect(cheap.map((room) => room.id)).toEqual(
      expect.arrayContaining(["accra-studio", "kumasi-modern-apartment"]),
    );
    expect(cheap.map((room) => room.id)).not.toContain("takoradi-apartment");

    const large = await searchRooms(db, { onlyAvailable: true, minBeds: 4 });
    expect(large.map((room) => room.id)).toEqual(["asokwa-duplex"]);

    const studios = await searchRooms(db, {
      onlyAvailable: true,
      category: "Studio",
    });
    expect(studios.map((room) => room.id)).toEqual(["accra-studio"]);

    await db.close();
  });

  it("excludes unavailable rooms and matches amenity keywords", async () => {
    const db = await openTestDatabase({ seed: true });
    await db.query(
      "UPDATE rooms SET state = 'booked' WHERE id = 'kumasi-modern-apartment'",
    );

    const balcony = await searchRooms(db, {
      onlyAvailable: true,
      keywords: ["balcony"],
    });
    expect(balcony.map((room) => room.id)).not.toContain(
      "kumasi-modern-apartment",
    );

    const parking = await searchRooms(db, {
      onlyAvailable: true,
      keywords: ["parking"],
    });
    expect(parking.map((room) => room.id)).toContain("asokwa-duplex");
    expect(parking.map((room) => room.id)).not.toContain(
      "kumasi-modern-apartment",
    );

    await db.close();
  });
});
