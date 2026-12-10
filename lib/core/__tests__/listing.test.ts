import { describe, expect, it } from "vitest";
import {
  FALLBACK_LISTING_IMAGES,
  validateListingInput,
  type ListingInput,
} from "../listing";

function input(overrides: Partial<ListingInput> = {}): ListingInput {
  return {
    title: "Modern 2-bedroom apartment",
    description: "Bright apartment with a balcony and covered parking.",
    category: "Apartment",
    location: "East Legon",
    region: "Greater Accra",
    monthlyRent: "1,500",
    beds: "2",
    baths: "1",
    imageUrl: "",
    imageAlt: "",
    ...overrides,
  };
}

describe("listing validation", () => {
  it("normalises a valid listing and falls back to a stock image", () => {
    const { fieldErrors, listing } = validateListingInput(
      input({ title: "  Modern   2-bedroom apartment  " }),
    );

    expect(fieldErrors).toEqual({});
    expect(listing).toMatchObject({
      title: "Modern 2-bedroom apartment",
      category: "Apartment",
      region: "Greater Accra",
      monthlyRentMinor: 150_000,
      beds: 2,
      baths: 1,
      imageUrl: FALLBACK_LISTING_IMAGES.Apartment,
      imageAlt: "Modern 2-bedroom apartment",
    });
  });

  it("accepts a custom photo URL and alt text", () => {
    const { listing } = validateListingInput(
      input({
        imageUrl: "https://example.com/home.jpg",
        imageAlt: "Sunny living room",
      }),
    );
    expect(listing?.imageUrl).toBe("https://example.com/home.jpg");
    expect(listing?.imageAlt).toBe("Sunny living room");
  });

  it("reports field errors instead of a listing", () => {
    const { fieldErrors, listing } = validateListingInput(
      input({
        title: "Hi",
        description: "Too short",
        category: "Castle",
        region: "Atlantis",
        monthlyRent: "lots",
        beds: "0",
        baths: "99",
        imageUrl: "not-a-url",
      }),
    );

    expect(listing).toBeUndefined();
    expect(fieldErrors.title).toBeTruthy();
    expect(fieldErrors.description).toBeTruthy();
    expect(fieldErrors.category).toBeTruthy();
    expect(fieldErrors.region).toBeTruthy();
    expect(fieldErrors.monthlyRent).toBeTruthy();
    expect(fieldErrors.beds).toBeTruthy();
    expect(fieldErrors.baths).toBeTruthy();
    expect(fieldErrors.imageUrl).toBeTruthy();
  });

  it("enforces the rent bounds", () => {
    expect(validateListingInput(input({ monthlyRent: "50" })).fieldErrors.monthlyRent)
      .toBeTruthy();
    expect(
      validateListingInput(input({ monthlyRent: "999999" })).fieldErrors
        .monthlyRent,
    ).toBeTruthy();
  });
});
