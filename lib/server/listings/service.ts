import { randomUUID } from "node:crypto";
import {
  validateListingInput,
  type ListingInput,
} from "@/lib/core/listing";
import type { Role } from "@/lib/core/rbac";
import type { Db } from "@/lib/server/db/client";
import { createRoom } from "@/lib/server/db/rooms";
import { getLandlordVerification } from "@/lib/server/db/verification-repo";

export class ListingValidationError extends Error {
  constructor(readonly fieldErrors: Record<string, string>) {
    super("Please fix the highlighted fields.");
    this.name = "ListingValidationError";
  }
}

export class ListingForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ListingForbiddenError";
  }
}

export interface ListingActor {
  id: string;
  role: Role;
}

/**
 * Publishes a new room. Two gates protect the marketplace: the actor must be a
 * landlord, and they must have a verified Ghana Card. The room is inserted as
 * `available` so tenants can request it immediately.
 */
export async function createListing(
  db: Db,
  actor: ListingActor,
  input: ListingInput,
  now: Date = new Date(),
): Promise<{ roomId: string }> {
  if (actor.role !== "landlord") {
    throw new ListingForbiddenError("Only landlord accounts can post a home.");
  }

  const verification = await getLandlordVerification(db, actor.id);
  if (verification?.verificationState !== "verified") {
    throw new ListingForbiddenError(
      "Verify your Ghana Card before posting a home.",
    );
  }

  const { fieldErrors, listing } = validateListingInput(input);
  if (!listing) {
    throw new ListingValidationError(fieldErrors);
  }

  const roomId = randomUUID();
  await createRoom(db, {
    id: roomId,
    landlordId: actor.id,
    ...listing,
    createdAt: now.toISOString(),
  });

  return { roomId };
}
