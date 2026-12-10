"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { LandlordFormState } from "@/components/landlord/form-state";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import {
  ListingForbiddenError,
  ListingValidationError,
  createListing,
} from "@/lib/server/listings/service";
import {
  VerificationValidationError,
  verifyGhanaCard,
} from "@/lib/server/verification/service";

export async function verifyGhanaCardAction(
  _prevState: LandlordFormState,
  formData: FormData,
): Promise<LandlordFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "landlord") {
    return { error: "Only landlord accounts can verify a Ghana Card." };
  }

  try {
    await verifyGhanaCard(
      await getDb(),
      { id: user.id, name: user.name, role: user.role },
      {
        cardNumber: String(formData.get("cardNumber") ?? ""),
        fullName: String(formData.get("fullName") ?? ""),
      },
    );
  } catch (error) {
    if (error instanceof VerificationValidationError) {
      return { fieldErrors: error.fieldErrors };
    }
    return {
      error:
        error instanceof Error ? error.message : "Verification failed.",
    };
  }

  revalidatePath("/landlord");
  redirect("/landlord?verified=1");
}

export async function createListingAction(
  _prevState: LandlordFormState,
  formData: FormData,
): Promise<LandlordFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "landlord") {
    return { error: "Only landlord accounts can post a home." };
  }

  try {
    await createListing(
      await getDb(),
      { id: user.id, role: user.role },
      {
        title: String(formData.get("title") ?? ""),
        description: String(formData.get("description") ?? ""),
        category: String(formData.get("category") ?? ""),
        location: String(formData.get("location") ?? ""),
        region: String(formData.get("region") ?? ""),
        monthlyRent: String(formData.get("monthlyRent") ?? ""),
        beds: String(formData.get("beds") ?? ""),
        baths: String(formData.get("baths") ?? ""),
        imageUrl: String(formData.get("imageUrl") ?? ""),
        imageAlt: String(formData.get("imageAlt") ?? ""),
      },
    );
  } catch (error) {
    if (error instanceof ListingValidationError) {
      return { fieldErrors: error.fieldErrors };
    }
    if (error instanceof ListingForbiddenError) {
      return { error: error.message };
    }
    return {
      error: error instanceof Error ? error.message : "Could not post the home.",
    };
  }

  revalidatePath("/landlord");
  revalidatePath("/dashboard");
  redirect("/landlord?posted=1");
}
