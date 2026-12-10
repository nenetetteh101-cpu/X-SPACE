import { formatGhs } from "@/lib/core/money";
import { computeQuote } from "@/lib/core/pricing";
import type { RoomState } from "@/lib/core/workflows";
import type { HomeListing } from "@/lib/data/homes";
import type { Db } from "./client";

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
export async function listRooms(
  db: Db,
  options: { includeUnavailable?: boolean } = {},
): Promise<RoomRecord[]> {
  const sql = options.includeUnavailable
    ? `${BASE_SELECT} ORDER BY r.created_at DESC, r.id`
    : `${BASE_SELECT} WHERE r.state NOT IN ('draft', 'unavailable')
       ORDER BY r.created_at DESC, r.id`;
  const rows = await db.query<Row>(sql);
  return rows.map(rowToRoom);
}

export async function getRoom(
  db: Db,
  roomId: string,
): Promise<RoomRecord | undefined> {
  const rows = await db.query<Row>(`${BASE_SELECT} WHERE r.id = $1`, [roomId]);
  return rows[0] ? rowToRoom(rows[0]) : undefined;
}

/** Rows scoped to one landlord (for a future "my listings" view). */
export async function listRoomsByLandlord(
  db: Db,
  landlordId: string,
): Promise<RoomRecord[]> {
  const rows = await db.query<Row>(
    `${BASE_SELECT} WHERE r.landlord_id = $1 ORDER BY r.created_at DESC, r.id`,
    [landlordId],
  );
  return rows.map(rowToRoom);
}

/** A room row created by a verified landlord from the posting form. */
export interface NewRoom {
  id: string;
  landlordId: string;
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
  createdAt: string;
}

/** Inserts a listing in the `available` state so tenants can request it. */
export async function createRoom(db: Db, room: NewRoom): Promise<void> {
  await db.query(
    `INSERT INTO rooms
       (id, landlord_id, title, description, category, location, region,
        image_url, image_alt, monthly_rent_minor, beds, baths, state, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'available', $13)`,
    [
      room.id,
      room.landlordId,
      room.title,
      room.description,
      room.category,
      room.location,
      room.region,
      room.imageUrl,
      room.imageAlt,
      room.monthlyRentMinor,
      room.beds,
      room.baths,
      room.createdAt,
    ],
  );
}

export async function countRoomsByLandlord(
  db: Db,
  landlordId: string,
): Promise<number> {
  const rows = await db.query<{ c: string | number }>(
    "SELECT COUNT(*) AS c FROM rooms WHERE landlord_id = $1",
    [landlordId],
  );
  return rows[0] ? Number(rows[0].c) : 0;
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
export async function searchRooms(
  db: Db,
  search: RoomSearch = {},
): Promise<RoomRecord[]> {
  const clauses: string[] = ["r.state NOT IN ('draft', 'unavailable')"];
  const params: unknown[] = [];

  if (search.onlyAvailable) {
    clauses.push("r.state = 'available'");
  }
  if (search.location) {
    params.push(`%${search.location}%`);
    const placeholder = `$${params.length}`;
    clauses.push(
      `(r.location ILIKE ${placeholder} OR r.region ILIKE ${placeholder} OR r.title ILIKE ${placeholder})`,
    );
  }
  if (search.category) {
    params.push(`%${search.category}%`);
    clauses.push(`r.category ILIKE $${params.length}`);
  }
  if (search.minBeds !== undefined && search.minBeds > 0) {
    params.push(search.minBeds);
    clauses.push(`r.beds >= $${params.length}`);
  }
  if (search.keywords && search.keywords.length > 0) {
    const keywordClauses = search.keywords.map((keyword) => {
      params.push(`%${keyword}%`);
      const placeholder = `$${params.length}`;
      return `(r.title ILIKE ${placeholder} OR r.description ILIKE ${placeholder} OR r.category ILIKE ${placeholder})`;
    });
    clauses.push(`(${keywordClauses.join(" OR ")})`);
  }

  const sql = `${BASE_SELECT} WHERE ${clauses.join(" AND ")}
    ORDER BY r.monthly_rent_minor ASC, r.created_at DESC`;
  let rooms = (await db.query<Row>(sql, params)).map(rowToRoom);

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
