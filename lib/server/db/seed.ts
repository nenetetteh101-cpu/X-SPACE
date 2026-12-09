import type { Db } from "./client";

/**
 * Demo landlord password: `XpaceDemo123` (scrypt hash, precomputed at build time
 * for `lib/core/auth`'s format). Every seeded landlord account shares it so the
 * landlord accept/pay flow can be exercised locally. Seeding is skipped in
 * production unless `XP_SEED=true`.
 */
const DEMO_PASSWORD_HASH =
  "scrypt$16384$8$1$6b08377ea0d0b74f363385b96f479350$f0d3f1543891755f5ebb788f705c74a44d69d802005d448462bf28ee732f45dae2468d5d8ab51fa36897b84dbdcce3f0648d5d4f1136cabad2f42234afe3b834";

interface SeedRoom {
  id: string;
  landlordId: string;
  landlordName: string;
  landlordEmail: string;
  landlordCode: string;
  title: string;
  description: string;
  category: string;
  location: string;
  region: string;
  image: string;
  alt: string;
  baseMonthlyRentMinor: number;
  beds: number;
  baths: number;
  daysAgo: number;
}

const unsplash = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=70`;

const SEED_ROOMS: SeedRoom[] = [
  {
    id: "kumasi-modern-apartment",
    landlordId: "seed-landlord-ama",
    landlordName: "Ama Mensah",
    landlordEmail: "ama.landlord@xpace.local",
    landlordCode: "XPLD-2026-000001",
    title: "Modern 2-bedroom apartment with a private balcony",
    description: "Secure apartment in Kumasi with a balcony and covered parking.",
    category: "Apartment",
    location: "Kumasi",
    region: "Ashanti",
    image: unsplash("photo-1600585154340-be6161a56a0c"),
    alt: "Modern apartment building with large windows",
    baseMonthlyRentMinor: 100_000,
    beds: 2,
    baths: 2,
    daysAgo: 4,
  },
  {
    id: "east-legon-family-home",
    landlordId: "seed-landlord-kwame",
    landlordName: "Kwame Boateng",
    landlordEmail: "kwame.landlord@xpace.local",
    landlordCode: "XPLD-2026-000002",
    title: "Spacious family home with a walled garden",
    description: "Three-bed family home with a garden and gated driveway.",
    category: "Family home",
    location: "East Legon",
    region: "Greater Accra",
    image: unsplash("photo-1568605114967-8130f3a36994"),
    alt: "Family house with a garden and driveway",
    baseMonthlyRentMinor: 228_000,
    beds: 3,
    baths: 3,
    daysAgo: 7,
  },
  {
    id: "tema-townhouse",
    landlordId: "seed-landlord-efua",
    landlordName: "Efua Owusu",
    landlordEmail: "efua.landlord@xpace.local",
    landlordCode: "XPLD-2026-000003",
    title: "Bright townhouse close to the beach road",
    description: "Townhouse with a front lawn, minutes from Tema beach road.",
    category: "Townhouse",
    location: "Tema",
    region: "Greater Accra",
    image: unsplash("photo-1570129477492-45c003edd2be"),
    alt: "Townhouse with a front lawn",
    baseMonthlyRentMinor: 170_000,
    beds: 3,
    baths: 2,
    daysAgo: 2,
  },
  {
    id: "accra-studio",
    landlordId: "seed-landlord-yaw",
    landlordName: "Yaw Antwi",
    landlordEmail: "yaw.landlord@xpace.local",
    landlordCode: "XPLD-2026-000004",
    title: "Compact studio with an open-plan kitchen",
    description: "Efficient studio in Accra with an open-plan kitchen.",
    category: "Studio",
    location: "Accra",
    region: "Greater Accra",
    image: unsplash("photo-1600566753086-00f18fb6b3ea"),
    alt: "Studio interior with an open-plan kitchen",
    baseMonthlyRentMinor: 66_000,
    beds: 1,
    baths: 1,
    daysAgo: 3,
  },
  {
    id: "asokwa-duplex",
    landlordId: "seed-landlord-abena",
    landlordName: "Abena Sarpong",
    landlordEmail: "abena.landlord@xpace.local",
    landlordCode: "XPLD-2026-000005",
    title: "Newly built duplex with parking for two cars",
    description: "New duplex in Asokwa with parking for two cars.",
    category: "Duplex",
    location: "Asokwa",
    region: "Ashanti",
    image: unsplash("photo-1600596542815-ffad4c1539a9"),
    alt: "Newly built duplex with a paved driveway",
    baseMonthlyRentMinor: 300_000,
    beds: 4,
    baths: 3,
    daysAgo: 5,
  },
  {
    id: "cape-coast-cottage",
    landlordId: "seed-landlord-kofi",
    landlordName: "Kofi Aidoo",
    landlordEmail: "kofi.landlord@xpace.local",
    landlordCode: "XPLD-2026-000006",
    title: "Quiet cottage a short walk from the castle",
    description: "Two-bed cottage surrounded by trees near Cape Coast Castle.",
    category: "Cottage",
    location: "Cape Coast",
    region: "Central",
    image: unsplash("photo-1600047509807-ba8f99d2cdde"),
    alt: "Small cottage surrounded by trees",
    baseMonthlyRentMinor: 120_000,
    beds: 2,
    baths: 1,
    daysAgo: 6,
  },
  {
    id: "takoradi-apartment",
    landlordId: "seed-landlord-adjoa",
    landlordName: "Adjoa Quaye",
    landlordEmail: "adjoa.landlord@xpace.local",
    landlordCode: "XPLD-2026-000007",
    title: "Furnished apartment with harbour views",
    description: "Furnished two-bed apartment in Takoradi with harbour views.",
    category: "Apartment",
    location: "Takoradi",
    region: "Western",
    image: unsplash("photo-1600607687939-ce8a6c25118c"),
    alt: "Furnished apartment interior with harbour light",
    baseMonthlyRentMinor: 150_000,
    beds: 2,
    baths: 2,
    daysAgo: 14,
  },
  {
    id: "tamale-bungalow",
    landlordId: "seed-landlord-sulemana",
    landlordName: "Sulemana Fuseini",
    landlordEmail: "sulemana.landlord@xpace.local",
    landlordCode: "XPLD-2026-000008",
    title: "Single-storey bungalow with a large yard",
    description: "Three-bed bungalow in Tamale with a large walled yard.",
    category: "Bungalow",
    location: "Tamale",
    region: "Northern",
    image: unsplash("photo-1600585154526-990dced4db0d"),
    alt: "Single-storey bungalow with a large yard",
    baseMonthlyRentMinor: 108_000,
    beds: 3,
    baths: 2,
    daysAgo: 7,
  },
];

/** Seeds demo rooms + landlord accounts the first time the database is empty. */
export async function seedIfEmpty(db: Db): Promise<void> {
  const count = await db.query<{ c: string | number }>(
    "SELECT COUNT(*) AS c FROM rooms",
  );
  if (count[0] && Number(count[0].c) > 0) return;

  const now = Date.now();
  for (const room of SEED_ROOMS) {
    await db.query(
      `INSERT INTO users
         (id, email, name, role, password_hash, google_sub, landlord_code, created_at)
       VALUES ($1, $2, $3, 'landlord', $4, NULL, $5, $6)
       ON CONFLICT DO NOTHING`,
      [
        room.landlordId,
        room.landlordEmail,
        room.landlordName,
        DEMO_PASSWORD_HASH,
        room.landlordCode,
        new Date(now).toISOString(),
      ],
    );
    await db.query(
      `INSERT INTO rooms
         (id, landlord_id, title, description, category, location, region,
          image_url, image_alt, monthly_rent_minor, beds, baths, state, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'available', $13)
       ON CONFLICT DO NOTHING`,
      [
        room.id,
        room.landlordId,
        room.title,
        room.description,
        room.category,
        room.location,
        room.region,
        room.image,
        room.alt,
        room.baseMonthlyRentMinor,
        room.beds,
        room.baths,
        new Date(now - room.daysAgo * 86_400_000).toISOString(),
      ],
    );
  }
}

/** Exposed for docs/tests: emails of the seeded landlord accounts. */
export const SEEDED_LANDLORDS = SEED_ROOMS.map((room) => ({
  email: room.landlordEmail,
  name: room.landlordName,
  roomId: room.id,
}));
