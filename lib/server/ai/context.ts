import type { PublicUser } from "@/lib/core/auth";
import { listBookingsForUser } from "@/lib/server/db/bookings-repo";
import type { Db } from "@/lib/server/db/client";
import { listRooms, searchRooms } from "@/lib/server/db/rooms";
import { buildSystemPrompt, type ChatMessage } from "./messages";
import { extractSearchCriteria } from "./search";

/**
 * Assembles the system prompt from live data. For the latest question it also
 * runs a real search over the inventory (budget, area, bedrooms, category,
 * amenities) so the assistant answers from matching listings rather than
 * guessing.
 */
export async function buildChatSystemPrompt(
  db: Db,
  user: PublicUser,
  messages: ChatMessage[],
): Promise<string> {
  const rooms = await listRooms(db);
  const lastUser = [...messages].reverse().find((message) => message.role === "user");

  const search = lastUser
    ? {
        query: lastUser.content,
        matches: await searchRooms(db, {
          ...extractSearchCriteria(lastUser.content, rooms),
          onlyAvailable: true,
          limit: 12,
        }),
      }
    : undefined;

  return buildSystemPrompt({
    user,
    rooms,
    bookings: await listBookingsForUser(db, user.id),
    search,
  });
}
