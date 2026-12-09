import { describe, expect, it } from "vitest";
import type { RoomRecord } from "@/lib/server/db/rooms";
import { extractSearchCriteria } from "@/lib/server/ai/search";

function room(overrides: Partial<RoomRecord>): RoomRecord {
  return {
    id: "room",
    landlordId: "ll",
    landlordName: "Landlord",
    landlordCode: null,
    title: "A home",
    description: "",
    category: "Apartment",
    location: "Accra",
    region: "Greater Accra",
    imageUrl: "",
    imageAlt: "",
    monthlyRentMinor: 100_000,
    beds: 1,
    baths: 1,
    state: "available",
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const rooms: RoomRecord[] = [
  room({ id: "kumasi", location: "Kumasi", region: "Ashanti" }),
  room({ id: "east-legon", location: "East Legon", region: "Greater Accra" }),
  room({ id: "accra", location: "Accra", region: "Greater Accra" }),
  room({ id: "takoradi", location: "Takoradi", region: "Western" }),
  room({ id: "asokwa", location: "Asokwa", region: "Ashanti" }),
];

describe("extractSearchCriteria", () => {
  it("extracts bedrooms, budget and a known location", () => {
    expect(
      extractSearchCriteria(
        "Find me a 2-bedroom under GH₵1,200 in Kumasi",
        rooms,
      ),
    ).toEqual({
      minBeds: 2,
      maxMonthlyRentMinor: 120_000,
      location: "Kumasi",
    });
  });

  it("understands studio, cedis and a city", () => {
    expect(
      extractSearchCriteria("studio in Accra for 600 cedis", rooms),
    ).toEqual({
      category: "Studio",
      maxMonthlyRentMinor: 60_000,
      location: "Accra",
    });
  });

  it("understands Ghanaian 'self-contained' and 'single room' as a studio", () => {
    expect(extractSearchCriteria("self-contained in Accra", rooms)).toEqual({
      category: "Studio",
      location: "Accra",
    });
    expect(extractSearchCriteria("a single room in Kumasi", rooms)).toEqual({
      category: "Studio",
      location: "Kumasi",
    });
  });

  it("understands worded bedrooms, categories, areas and amenities", () => {
    expect(
      extractSearchCriteria(
        "three bedroom family home in East Legon with garden",
        rooms,
      ),
    ).toEqual({
      minBeds: 3,
      category: "Family home",
      location: "East Legon",
      keywords: ["garden"],
    });
  });

  it("parses the 'k' shorthand and ignores tiny numbers", () => {
    expect(extractSearchCriteria("something under 1.5k", rooms)).toEqual({
      maxMonthlyRentMinor: 150_000,
    });
    expect(extractSearchCriteria("a place for up to 2 people", rooms)).toEqual(
      {},
    );
  });

  it("falls back to a place name that is not in the catalogue yet", () => {
    expect(extractSearchCriteria("any rooms in Ho?", rooms)).toEqual({
      location: "Ho",
    });
  });

  it("does not mistake 'near the beach' for a place", () => {
    expect(extractSearchCriteria("near the beach", rooms)).toEqual({
      keywords: ["beach"],
    });
  });

  it("returns no criteria for a vague question", () => {
    expect(extractSearchCriteria("hello there", rooms)).toEqual({});
  });
});
