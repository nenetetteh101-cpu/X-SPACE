import { describe, expect, it } from "vitest";
import type { ListingInput } from "@/lib/core/listing";
import { getRoom, listRoomsByLandlord } from "@/lib/server/db/rooms";
import { openTestDatabase, type TestDb } from "@/lib/server/db/testing";
import { getLandlordVerification } from "@/lib/server/db/verification-repo";
import {
  ListingForbiddenError,
  ListingValidationError,
  createListing,
} from "@/lib/server/listings/service";
import {
  VerificationValidationError,
  verifyGhanaCard,
} from "@/lib/server/verification/service";

const LANDLORD = "landlord-1";
const TENANT = "tenant-1";

async function setupUsers(db: TestDb): Promise<void> {
  const at = new Date().toISOString();
  await db.query(
    `INSERT INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES ($1, $2, $3, 'landlord', NULL, NULL, NULL, $4)`,
    [LANDLORD, "ama@landlord.local", "Ama Mensah", at],
  );
  await db.query(
    `INSERT INTO users
       (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
     VALUES ($1, $2, $3, 'tenant', NULL, NULL, NULL, $4)`,
    [TENANT, "tenant@local", "Kojo Owusu", at],
  );
}

function listing(overrides: Partial<ListingInput> = {}): ListingInput {
  return {
    title: "Modern 2-bedroom apartment",
    description: "Bright apartment with a balcony and covered parking.",
    category: "Apartment",
    location: "East Legon",
    region: "Greater Accra",
    monthlyRent: "1,500",
    beds: "2",
    baths: "1",
    ...overrides,
  };
}

describe("landlord verification and posting", () => {
  it("blocks posting until the Ghana Card is verified", async () => {
    const db = await openTestDatabase({ seed: false });
    await setupUsers(db);

    await expect(
      createListing(db, { id: LANDLORD, role: "landlord" }, listing()),
    ).rejects.toBeInstanceOf(ListingForbiddenError);

    await db.close();
  });

  it("verifies the card, allocates a code and publishes the home", async () => {
    const db = await openTestDatabase({ seed: false });
    await setupUsers(db);

    const verified = await verifyGhanaCard(
      db,
      { id: LANDLORD, name: "Ama Mensah", role: "landlord" },
      { cardNumber: "gha-123456789-0", fullName: "Ama Mensah" },
    );

    expect(verified.verificationState).toBe("verified");
    expect(verified.ghanaCardNumber).toBe("GHA-123456789-0");
    expect(verified.landlordCode).toMatch(/^XPLD-\d{4}-\d{6}$/);

    const { roomId } = await createListing(
      db,
      { id: LANDLORD, role: "landlord" },
      listing(),
    );

    const room = await getRoom(db, roomId);
    expect(room).toMatchObject({
      landlordId: LANDLORD,
      title: "Modern 2-bedroom apartment",
      category: "Apartment",
      location: "East Legon",
      region: "Greater Accra",
      monthlyRentMinor: 150_000,
      beds: 2,
      baths: 1,
      state: "available",
    });

    expect(await listRoomsByLandlord(db, LANDLORD)).toHaveLength(1);

    // Re-verifying is a no-op and keeps the same landlord code.
    const again = await verifyGhanaCard(
      db,
      { id: LANDLORD, name: "Ama Mensah", role: "landlord" },
      { cardNumber: "GHA-123456789-0", fullName: "Ama Mensah" },
    );
    expect(again.landlordCode).toBe(verified.landlordCode);

    await db.close();
  });

  it("rejects non-landlords and malformed submissions", async () => {
    const db = await openTestDatabase({ seed: false });
    await setupUsers(db);

    await expect(
      verifyGhanaCard(
        db,
        { id: TENANT, name: "Kojo Owusu", role: "tenant" },
        { cardNumber: "GHA-123456789-0", fullName: "Kojo Owusu" },
      ),
    ).rejects.toThrow(/Only landlord/);

    await expect(
      verifyGhanaCard(
        db,
        { id: LANDLORD, name: "Ama Mensah", role: "landlord" },
        { cardNumber: "nope", fullName: "A" },
      ),
    ).rejects.toBeInstanceOf(VerificationValidationError);

    // Still unverified after a failed attempt.
    expect(
      (await getLandlordVerification(db, LANDLORD))?.verificationState,
    ).toBe("unverified");

    await db.close();
  });

  it("validates the listing before inserting", async () => {
    const db = await openTestDatabase({ seed: false });
    await setupUsers(db);
    await verifyGhanaCard(
      db,
      { id: LANDLORD, name: "Ama Mensah", role: "landlord" },
      { cardNumber: "GHA-123456789-0", fullName: "Ama Mensah" },
    );

    await expect(
      createListing(
        db,
        { id: LANDLORD, role: "landlord" },
        listing({ title: "Hi", monthlyRent: "free" }),
      ),
    ).rejects.toBeInstanceOf(ListingValidationError);

    expect(await listRoomsByLandlord(db, LANDLORD)).toHaveLength(0);
    await db.close();
  });
});
