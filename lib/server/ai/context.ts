import type { DatabaseSync } from "node:sqlite";
import type { PublicUser } from "@/lib/core/auth";
import { listBookingsForUser } from "@/lib/server/db/bookings-repo";
import { listRooms, searchRooms } from "@/lib/server/db/rooms";
import { buildSystemPrompt, type ChatMessage } from "./messages";
import { extractSearchCriteria } from "./search";

/**
 * Assembles the system prompt from live data. For the latest question it also
 * runs a real search over the inventory (budget, area, bedrooms, category,
 * amenities) so the assistant answers from matching listings rather than
 * guessing.
 */
export function buildChatSystemPrompt(
  db: DatabaseSync,
  user: PublicUser,
  messages: ChatMessage[],
): string {
  const rooms = listRooms(db);
  const lastUser = [...messages].reverse().find((message) => message.role === "user");

  const search = lastUser
    ? {
        query: lastUser.content,
        matches: searchRooms(db, {
          ...extractSearchCriteria(lastUser.content, rooms),
          onlyAvailable: true,
          limit: 12,
        }),
      }
    : undefined;

  return buildSystemPrompt({
    user,
    rooms,
    bookings: listBookingsForUser(db, user.id),
    search,
  });
}
