import type { RoomRecord, RoomSearch } from "@/lib/server/db/rooms";

/** Search fields extracted from a natural-language question. */
export type SearchCriteria = Omit<RoomSearch, "onlyAvailable" | "limit">;

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

/** Words that end a place name in the "in/around <place>" fallback. */
const PLACE_STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "around",
  "at",
  "below",
  "for",
  "ghana",
  "in",
  "less",
  "max",
  "maximum",
  "me",
  "my",
  "near",
  "please",
  "the",
  "this",
  "that",
  "under",
  "up",
  "with",
]);

/** Currency amounts: GH₵1,500 / 1500 cedis / 1.5k / "under 2,000". */
function parseBudgetMinor(text: string): number | undefined {
  const amount = String.raw`([\d][\d,]*(?:\.\d+)?)\s*(k)?`;
  const patterns = [
    new RegExp(String.raw`(?:gh[₵c]|ghs|cedis?)\s*${amount}`, "i"),
    new RegExp(String.raw`${amount}\s*(?:gh[₵c]|ghs|cedis?)`, "i"),
    new RegExp(
      String.raw`(?:under|below|less than|max(?:imum)?|up to|not more than|<=?|≤)\s*(?:gh[₵c]|ghs|cedis?)?\s*${amount}`,
      "i",
    ),
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (!match) continue;
    const cedis = Number(match[1].replace(/,/g, "")) * (match[2] ? 1_000 : 1);
    // Ignore tiny numbers ("up to 2 people") that cannot be a monthly rent.
    if (Number.isFinite(cedis) && cedis >= 50) {
      return Math.round(cedis * 100);
    }
  }
  return undefined;
}

function parseBeds(text: string): number | undefined {
  const numeric =
    /\b(\d+)\s*(?:-|\s)?\s*(?:bed(?:room)?s?|br)\b/i.exec(text) ??
    /\b(?:bed(?:room)?s?)\s*(\d+)\b/i.exec(text);
  if (numeric) return Number(numeric[1]);

  const worded = /\b(one|two|three|four|five|six)\s*(?:-|\s)?\s*(?:bed(?:room)?s?)\b/i.exec(
    text,
  );
  return worded ? WORD_NUMBERS[worded[1].toLowerCase()] : undefined;
}

const CATEGORY_PATTERNS: Array<[RegExp, string]> = [
  [/\bstudios?\b|\bself[-\s]?contained\b|\bsingle[-\s]rooms?\b/i, "Studio"],
  [/\bduplex(?:es)?\b/i, "Duplex"],
  [/\btown\s?houses?\b/i, "Townhouse"],
  [/\bbungalows?\b/i, "Bungalow"],
  [/\bcottages?\b/i, "Cottage"],
  [/\bfamily\s+(?:home|house)\b/i, "Family home"],
  [/\bapartments?\b|\bflats?\b/i, "Apartment"],
];

function parseCategory(text: string): string | undefined {
  return CATEGORY_PATTERNS.find(([pattern]) => pattern.test(text))?.[1];
}

function parseLocation(
  text: string,
  rooms: RoomRecord[],
): string | undefined {
  const lower = text.toLowerCase();
  const candidates = new Set<string>();
  for (const room of rooms) {
    for (const part of `${room.location},${room.region}`.split(",")) {
      const value = part.trim();
      if (value.length >= 3) candidates.add(value);
    }
  }

  const known = [...candidates]
    .filter((candidate) => lower.includes(candidate.toLowerCase()))
    .sort((a, b) => b.length - a.length)[0];
  if (known) return known;

  // Fallback for places not yet in the catalogue: "in Ho", "near Cape Coast".
  const match =
    /\b(?:in|around|near|at)\s+([A-Za-z][A-Za-z'-]*)(?:\s+([A-Za-z][A-Za-z'-]*))?/i.exec(
      text,
    );
  if (!match) return undefined;

  const first = match[1];
  if (PLACE_STOPWORDS.has(first.toLowerCase())) return undefined;

  const second = match[2];
  const place =
    second && !PLACE_STOPWORDS.has(second.toLowerCase())
      ? `${first} ${second}`
      : first;
  return place;
}

const AMENITY_WORDS = [
  "balcony",
  "garden",
  "parking",
  "furnished",
  "beach",
  "castle",
  "yard",
  "quiet",
  "secure",
  "walled",
  "lawn",
  "gated",
  "open-plan",
];

function parseKeywords(text: string): string[] | undefined {
  const lower = text.toLowerCase();
  const found = AMENITY_WORDS.filter((word) => lower.includes(word));
  return found.length > 0 ? found : undefined;
}

/**
 * Turns a question like "2-bedroom under GH₵1,500 in Accra with parking"
 * into database search criteria. Pure so it is easy to test and reason about.
 */
export function extractSearchCriteria(
  text: string,
  rooms: RoomRecord[],
): SearchCriteria {
  const criteria: SearchCriteria = {};

  const budget = parseBudgetMinor(text);
  if (budget !== undefined) criteria.maxMonthlyRentMinor = budget;

  const beds = parseBeds(text);
  if (beds !== undefined) criteria.minBeds = beds;

  const category = parseCategory(text);
  if (category !== undefined) criteria.category = category;

  const location = parseLocation(text, rooms);
  if (location !== undefined) criteria.location = location;

  const keywords = parseKeywords(text);
  if (keywords !== undefined) criteria.keywords = keywords;

  return criteria;
}
