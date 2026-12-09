import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { StoredUser } from "@/lib/core/auth";
import { openDatabase } from "@/lib/server/db/client";
import { SCHEMA_SQL } from "@/lib/server/db/schema";
import { SqliteBookingStore } from "@/lib/server/db/sqlite-booking-store";
import {
  listRooms,
  getRoom,
  roomToHomeListing,
  searchRooms,
} from "@/lib/server/db/rooms";
import { SqliteUserStore } from "@/lib/server/db/sqlite-user-store";

function now(): string {
  return new Date().toISOString();
}

function insertLandlordAndRooms(db: ReturnType<typeof openDatabase>): void {
  const at = now();
  db.prepare(
    `INSERT INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES (?, ?, ?, 'landlord', NULL, NULL, ?, ?)`,
  ).run("ll-1", "ll@test.local", "Landlord One", "XPLD-2026-000001", at);

  db.prepare(
    `INSERT INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES (?, ?, ?, 'tenant', NULL, NULL, NULL, ?)`,
  ).run("tenant-1", "tenant1@test.local", "Tenant One", at);

  const insertRoom = db.prepare(
    `INSERT INTO rooms
       (id, landlord_id, title, description, category, location, region,
        image_url, image_alt, monthly_rent_minor, beds, baths, state, created_at)
     VALUES (?, 'll-1', ?, 'desc', 'Apartment', 'Accra', 'Greater Accra',
        'https://example.test/room.jpg', 'alt text', 100000, 2, 1, ?, ?)`,
  );
  insertRoom.run("room-1", "Room One", "available", at);
  insertRoom.run("room-2", "Room Two", "available", at);
  insertRoom.run("room-3", "Room Three", "available", at);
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

describe("SqliteUserStore", () => {
  it("creates, finds (case-insensitively), links and updates users", async () => {
    const db = openDatabase(":memory:", { seed: false });
    const store = new SqliteUserStore(db);

    await store.create(sampleUser());
    expect((await store.findById("user-1"))?.email).toBe("ama@example.com");
    expect((await store.findByEmail("AMA@Example.com"))?.id).toBe("user-1");

    await store.update(sampleUser({ googleSub: "google-123", name: "Ama O." }));
    const linked = await store.findByGoogleSub("google-123");
    expect(linked?.name).toBe("Ama O.");

    await expect(store.create(sampleUser({ id: "user-2" }))).rejects.toThrow();
    db.close();
  });
});

describe("SqliteBookingStore", () => {
  it("holds, reserves and confirms a room atomically", () => {
    const db = openDatabase(":memory:", { seed: false });
    insertLandlordAndRooms(db);
    const store = new SqliteBookingStore(db);
    const expires = new Date(Date.now() + 60_000).toISOString();

    expect(store.getRoom("room-1")?.state).toBe("available");
    expect(store.tryHold("room-1", "b1", expires)).toBe(true);
    expect(store.getRoom("room-1")?.state).toBe("on_request");
    expect(store.getRoom("room-1")?.heldBy).toBe("b1");
    // Second booking cannot take the hold.
    expect(store.tryHold("room-1", "b2", expires)).toBe(false);

    store.reserveRoom("room-1", "b1");
    expect(store.getRoom("room-1")?.state).toBe("reserved");

    store.confirmRoom("room-1", "b1");
    expect(store.getRoom("room-1")?.state).toBe("booked");

    db.close();
  });

  it("releases a hold back to available", () => {
    const db = openDatabase(":memory:", { seed: false });
    insertLandlordAndRooms(db);
    const store = new SqliteBookingStore(db);
    const expires = new Date(Date.now() + 60_000).toISOString();

    expect(store.tryHold("room-2", "b9", expires)).toBe(true);
    store.releaseRoom("room-2", "b9");
    expect(store.getRoom("room-2")?.state).toBe("available");
    expect(store.getRoom("room-2")?.heldBy).toBeUndefined();

    db.close();
  });

  it("persists and reads bookings", () => {
    const db = openDatabase(":memory:", { seed: false });
    insertLandlordAndRooms(db);
    const store = new SqliteBookingStore(db);
    const at = now();

    store.saveBooking({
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
    expect(store.getBooking("b1")?.state).toBe("requested");

    store.saveBooking({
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
    expect(store.getBooking("b1")?.state).toBe("accepted");
    expect(store.listBookings()).toHaveLength(1);

    db.close();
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
  it("lists seeded rooms and maps them to home-card listings", () => {
    const db = openDatabase(":memory:", { seed: true });

    const rooms = listRooms(db);
    expect(rooms.length).toBe(8);
    expect(getRoom(db, "kumasi-modern-apartment")?.landlordName).toBe(
      "Ama Mensah",
    );

    const listing = roomToHomeListing(rooms[0]);
    expect(listing.id).toBe(rooms[0].id);
    expect(listing.price).toMatch(/^GH₵[\d,]+(\.\d{2})? \/ mo$/);
    expect(listing.listed).toMatch(/today|yesterday|ago/);
    expect(listing.landlord).toBeTruthy();

    db.close();
  });

  it("searches available inventory by area, budget, bedrooms and category", () => {
    const db = openDatabase(":memory:", { seed: true });

    const inAccra = searchRooms(db, {
      onlyAvailable: true,
      location: "Accra",
    });
    expect(inAccra.map((room) => room.id)).toEqual(
      expect.arrayContaining(["accra-studio", "east-legon-family-home"]),
    );

    const cheap = searchRooms(db, {
      onlyAvailable: true,
      maxMonthlyRentMinor: 105_000,
    });
    expect(cheap.map((room) => room.id)).toEqual(
      expect.arrayContaining(["accra-studio", "kumasi-modern-apartment"]),
    );
    expect(cheap.map((room) => room.id)).not.toContain("takoradi-apartment");

    const large = searchRooms(db, { onlyAvailable: true, minBeds: 4 });
    expect(large.map((room) => room.id)).toEqual(["asokwa-duplex"]);

    const studios = searchRooms(db, {
      onlyAvailable: true,
      category: "Studio",
    });
    expect(studios.map((room) => room.id)).toEqual(["accra-studio"]);

    db.close();
  });

  it("excludes unavailable rooms and matches amenity keywords", () => {
    const db = openDatabase(":memory:", { seed: true });
    db.prepare(
      "UPDATE rooms SET state = 'booked' WHERE id = 'kumasi-modern-apartment'",
    ).run();

    const balcony = searchRooms(db, {
      onlyAvailable: true,
      keywords: ["balcony"],
    });
    expect(balcony.map((room) => room.id)).not.toContain(
      "kumasi-modern-apartment",
    );

    const parking = searchRooms(db, {
      onlyAvailable: true,
      keywords: ["parking"],
    });
    expect(parking.map((room) => room.id)).toContain("asokwa-duplex");
    expect(parking.map((room) => room.id)).not.toContain(
      "kumasi-modern-apartment",
    );

    db.close();
  });
});
