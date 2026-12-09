"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PublicUser } from "@/lib/core/auth";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import {
  acceptBooking,
  cancelBooking,
  payBooking,
  rejectBooking,
  requestBooking,
} from "./service";

async function requireUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function back(path: string, key: string, value: string): never {
  redirect(`${path}?${key}=${encodeURIComponent(value)}`);
}

export async function requestBookingAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const roomId = String(formData.get("roomId") ?? "");
  const months = Number(formData.get("months") ?? 12);

  try {
    await requestBooking(await getDb(), {
      actorId: user.id,
      role: user.role,
      roomId,
      months,
    });
  } catch (error) {
    back(`/homes/${encodeURIComponent(roomId)}`, "error", message(error));
  }

  revalidatePath("/bookings");
  revalidatePath("/dashboard");
  back("/bookings", "requested", "1");
}

export async function acceptBookingAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const bookingId = String(formData.get("bookingId") ?? "");

  try {
    await acceptBooking(await getDb(), {
      actorId: user.id,
      role: user.role,
      bookingId,
    });
  } catch (error) {
    back("/bookings", "error", message(error));
  }

  revalidatePath("/bookings");
  back("/bookings", "accepted", "1");
}

export async function rejectBookingAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const bookingId = String(formData.get("bookingId") ?? "");

  try {
    await rejectBooking(await getDb(), {
      actorId: user.id,
      role: user.role,
      bookingId,
    });
  } catch (error) {
    back("/bookings", "error", message(error));
  }

  revalidatePath("/bookings");
  back("/bookings", "rejected", "1");
}

export async function cancelBookingAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const bookingId = String(formData.get("bookingId") ?? "");

  try {
    await cancelBooking(await getDb(), {
      actorId: user.id,
      role: user.role,
      bookingId,
    });
  } catch (error) {
    back("/bookings", "error", message(error));
  }

  revalidatePath("/bookings");
  back("/bookings", "cancelled", "1");
}

export async function payBookingAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const bookingId = String(formData.get("bookingId") ?? "");
  const method = String(formData.get("method") ?? "momo");
  const paymentMethod = method === "bank" ? "bank" : "momo";

  try {
    await payBooking(await getDb(), {
      actorId: user.id,
      role: user.role,
      bookingId,
      method: paymentMethod,
    });
  } catch (error) {
    back("/bookings", "error", message(error));
  }

  revalidatePath("/bookings");
  revalidatePath("/dashboard");
  back("/bookings", "paid", "1");
}
