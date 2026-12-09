import type { DatabaseSync } from "node:sqlite";
import { formatGhs } from "@/lib/core/money";
import { computeQuote } from "@/lib/core/pricing";
import type { RoomState } from "@/lib/core/workflows";
import type { HomeListing } from "@/lib/data/homes";

export interface RoomRecord {
  id: string;
  landlordId: string;
  landlordName: string;
  landlordCode: string | null;
  title: string;
  description: string;
  category: string;
  location: string;
  region: string;
  imageUrl: string;
  imageAlt: string;
  monthlyRentMinor: number;
  beds: number;
  baths: number;
  state: RoomState;
  createdAt: string;
}

type Row = Record<string, unknown>;

const BASE_SELECT = `
  SELECT r.id, r.landlord_id, u.name AS landlord_name, u.landlord_code,
         r.title, r.description, r.category, r.location, r.region,
         r.image_url, r.image_alt, r.monthly_rent_minor, r.beds, r.baths,
         r.state, r.created_at
    FROM rooms r
    JOIN users u ON u.id = r.landlord_id
`;

function rowToRoom(row: Row): RoomRecord {
  return {
    id: String(row.id),
    landlordId: String(row.landlord_id),
    landlordName: String(row.landlord_name),
    landlordCode:
      row.landlord_code === null || row.landlord_code === undefined
        ? null
        : String(row.landlord_code),
    title: String(row.title),
    description: String(row.description),
    category: String(row.category),
    location: String(row.location),
    region: String(row.region),
    imageUrl: String(row.image_url),
    imageAlt: String(row.image_alt),
    monthlyRentMinor: Number(row.monthly_rent_minor),
    beds: Number(row.beds),
    baths: Number(row.baths),
    state: String(row.state) as RoomState,
    createdAt: String(row.created_at),
  };
}

/** Rooms visible in the marketplace (everything except drafts/unavailable). */
export function listRooms(
  db: DatabaseSync,
  options: { includeUnavailable?: boolean } = {},
): RoomRecord[] {
  const sql = options.includeUnavailable
    ? `${BASE_SELECT} ORDER BY r.created_at DESC, r.id`
    : `${BASE_SELECT} WHERE r.state NOT IN ('draft', 'unavailable')
       ORDER BY r.created_at DESC, r.id`;
  const rows = db.prepare(sql).all() as Row[];
  return rows.map(rowToRoom);
}

export function getRoom(db: DatabaseSync, roomId: string): RoomRecord | undefined {
  const row = db
    .prepare(`${BASE_SELECT} WHERE r.id = ?`)
    .get(roomId) as Row | undefined;
  return row ? rowToRoom(row) : undefined;
}

/** Rows scoped to one landlord (for a future "my listings" view). */
export function listRoomsByLandlord(
  db: DatabaseSync,
  landlordId: string,
): RoomRecord[] {
  const rows = db
    .prepare(
      `${BASE_SELECT} WHERE r.landlord_id = ? ORDER BY r.created_at DESC, r.id`,
    )
    .all(landlordId) as Row[];
  return rows.map(rowToRoom);
}

export interface RoomSearch {
  /** Matches location, region or title (case-insensitive substring). */
  location?: string;
  /** Matches the category (case-insensitive substring). */
  category?: string;
  /** Minimum number of bedrooms. */
  minBeds?: number;
  /** Tenant-facing monthly budget in pesewas (includes the service markup). */
  maxMonthlyRentMinor?: number;
  /** Amenity words matched against title/description/category (any match). */
  keywords?: string[];
  /** Restrict to rooms whose state is exactly `available`. */
  onlyAvailable?: boolean;
  /** Maximum results. Defaults to 12. */
  limit?: number;
}

/** What a tenant sees per month for this room, including the X-Pace markup. */
export function tenantMonthlyRentMinor(room: RoomRecord): number {
  return computeQuote({
    baseMonthlyRentMinor: room.monthlyRentMinor,
    months: 1,
  }).tenantMonthlyRentMinor;
}

/**
 * Searches the live inventory. Used by the AI assistant to answer
 * "find me a …" questions against real listings instead of guessing.
 * Returns cheapest first.
 */
export function searchRooms(
  db: DatabaseSync,
  search: RoomSearch = {},
): RoomRecord[] {
  const clauses: string[] = ["r.state NOT IN ('draft', 'unavailable')"];
  const params: (string | number)[] = [];

  if (search.onlyAvailable) {
    clauses.push("r.state = 'available'");
  }
  if (search.location) {
    clauses.push("(r.location LIKE ? OR r.region LIKE ? OR r.title LIKE ?)");
    const like = `%${search.location}%`;
    params.push(like, like, like);
  }
  if (search.category) {
    clauses.push("r.category LIKE ?");
    params.push(`%${search.category}%`);
  }
  if (search.minBeds !== undefined && search.minBeds > 0) {
    clauses.push("r.beds >= ?");
    params.push(search.minBeds);
  }
  if (search.keywords && search.keywords.length > 0) {
    const keywordClauses = search.keywords.map(
      () => "(r.title LIKE ? OR r.description LIKE ? OR r.category LIKE ?)",
    );
    clauses.push(`(${keywordClauses.join(" OR ")})`);
    for (const keyword of search.keywords) {
      const like = `%${keyword}%`;
      params.push(like, like, like);
    }
  }

  const sql = `${BASE_SELECT} WHERE ${clauses.join(" AND ")}
    ORDER BY r.monthly_rent_minor ASC, r.created_at DESC`;
  let rooms = (db.prepare(sql).all(...params) as Row[]).map(rowToRoom);

  if (search.maxMonthlyRentMinor !== undefined) {
    const budget = search.maxMonthlyRentMinor;
    rooms = rooms.filter((room) => tenantMonthlyRentMinor(room) <= budget);
  }

  return rooms.slice(0, search.limit ?? 12);
}

function formatRent(monthlyRentMinor: number): string {
  const [whole, fraction] = formatGhs(monthlyRentMinor).split(".");
  const grouped = Number(whole).toLocaleString("en-US");
  const suffix = fraction === "00" ? "" : `.${fraction}`;
  return `GH₵${grouped}${suffix} / mo`;
}

function relativeTime(isoDate: string, now: number): string {
  const diff = now - Date.parse(isoDate);
  if (!Number.isFinite(diff) || diff < 86_400_000) return "today";
  const days = Math.floor(diff / 86_400_000);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? "1 week ago" : `${weeks} weeks ago`;
}

/** Maps a database room to the shape the Uiverse home card renders. */
export function roomToHomeListing(
  room: RoomRecord,
  now: number = Date.now(),
): HomeListing {
  return {
    id: room.id,
    image: room.imageUrl,
    alt: room.imageAlt || room.title,
    category: room.category,
    title: room.title,
    landlord: room.landlordName,
    listed: relativeTime(room.createdAt, now),
    price: formatRent(room.monthlyRentMinor),
    location: room.location,
    beds: room.beds,
    baths: room.baths,
  };
}

export { formatRent, relativeTime };
