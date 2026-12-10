import { parseGhs } from "./money";

export const LISTING_CATEGORIES = [
  "Apartment",
  "Family home",
  "Townhouse",
  "Studio",
  "Duplex",
  "Bungalow",
  "Cottage",
  "Self-contained",
] as const;

export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export const GHANA_REGIONS = [
  "Ahafo",
  "Ashanti",
  "Bono",
  "Bono East",
  "Central",
  "Eastern",
  "Greater Accra",
  "North East",
  "Northern",
  "Oti",
  "Savannah",
  "Upper East",
  "Upper West",
  "Volta",
  "Western",
  "Western North",
] as const;

export type GhanaRegion = (typeof GHANA_REGIONS)[number];

/** GH₵500,000/month — a generous ceiling that still catches fat-finger input. */
export const MAX_MONTHLY_RENT_MINOR = 50_000_000;

const unsplash = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=75`;

/** Sensible stock photo when the landlord does not paste their own URL. */
export const FALLBACK_LISTING_IMAGES: Record<ListingCategory, string> = {
  Apartment: unsplash("photo-1600585154340-be6161a56a0c"),
  "Family home": unsplash("photo-1568605114967-8130f3a36994"),
  Townhouse: unsplash("photo-1570129477492-45c003edd2be"),
  Studio: unsplash("photo-1600566753086-00f18fb6b3ea"),
  Duplex: unsplash("photo-1600596542815-ffad4c1539a9"),
  Bungalow: unsplash("photo-1600585154526-990dced4db0d"),
  Cottage: unsplash("photo-1600047509807-ba8f99d2cdde"),
  "Self-contained": unsplash("photo-1522708323590-d24dbb6b0267"),
};

export interface ListingInput {
  title: string;
  description: string;
  category: string;
  location: string;
  region: string;
  monthlyRent: string;
  beds: string;
  baths: string;
  imageUrl?: string;
  imageAlt?: string;
}

export interface ValidatedListing {
  title: string;
  description: string;
  category: ListingCategory;
  location: string;
  region: GhanaRegion;
  monthlyRentMinor: number;
  beds: number;
  baths: number;
  imageUrl: string;
  imageAlt: string;
}

export type ListingFieldErrors = Record<string, string>;

function parseCount(
  value: string,
  min: number,
  max: number,
): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return parsed >= min && parsed <= max ? parsed : null;
}

/**
 * Validates the landlord's listing form. Returns field errors for the UI, or a
 * normalised listing ready to insert. Pure — no database or framework calls.
 */
export function validateListingInput(input: ListingInput): {
  fieldErrors: ListingFieldErrors;
  listing?: ValidatedListing;
} {
  const fieldErrors: ListingFieldErrors = {};

  const title = input.title.trim().replace(/\s+/g, " ");
  if (title.length < 5) {
    fieldErrors.title = "Give the home a title of at least 5 characters.";
  } else if (title.length > 120) {
    fieldErrors.title = "Keep the title under 120 characters.";
  }

  const description = input.description.trim();
  if (description.length < 20) {
    fieldErrors.description = "Describe the home in at least 20 characters.";
  } else if (description.length > 1200) {
    fieldErrors.description = "Keep the description under 1,200 characters.";
  }

  const category = (LISTING_CATEGORIES as readonly string[]).includes(
    input.category,
  )
    ? (input.category as ListingCategory)
    : null;
  if (!category) fieldErrors.category = "Choose a category.";

  const location = input.location.trim().replace(/\s+/g, " ");
  if (location.length < 2) {
    fieldErrors.location = "Say where the home is, e.g. East Legon.";
  } else if (location.length > 80) {
    fieldErrors.location = "Keep the location under 80 characters.";
  }

  const region = (GHANA_REGIONS as readonly string[]).includes(input.region)
    ? (input.region as GhanaRegion)
    : null;
  if (!region) fieldErrors.region = "Choose the region.";

  let monthlyRentMinor = 0;
  try {
    monthlyRentMinor = parseGhs(input.monthlyRent);
    if (monthlyRentMinor < 10_000) {
      fieldErrors.monthlyRent = "Monthly rent must be at least GH₵100.";
    } else if (monthlyRentMinor > MAX_MONTHLY_RENT_MINOR) {
      fieldErrors.monthlyRent = "That rent looks too high. Check the amount.";
    }
  } catch {
    fieldErrors.monthlyRent =
      "Enter the monthly rent, e.g. 1500 or 1,500.00 (no currency symbol).";
  }

  const beds = parseCount(input.beds, 1, 20);
  if (beds === null) fieldErrors.beds = "Choose 1–20 bedrooms.";

  const baths = parseCount(input.baths, 1, 20);
  if (baths === null) fieldErrors.baths = "Choose 1–20 bathrooms.";

  const rawImage = (input.imageUrl ?? "").trim();
  let imageUrl = category ? FALLBACK_LISTING_IMAGES[category] : "";
  if (rawImage) {
    if (!/^https?:\/\/\S+$/i.test(rawImage)) {
      fieldErrors.imageUrl =
        "Paste a photo URL starting with http:// or https://, or leave it blank.";
    } else {
      imageUrl = rawImage;
    }
  }

  const imageAlt =
    (input.imageAlt ?? "").trim().replace(/\s+/g, " ") || title;

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  return {
    fieldErrors,
    listing: {
      title,
      description,
      category: category!,
      location,
      region: region!,
      monthlyRentMinor,
      beds: beds!,
      baths: baths!,
      imageUrl,
      imageAlt,
    },
  };
}
