"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import { markAllNotificationsRead } from "@/lib/server/db/notifications-repo";

export async function markNotificationsReadAction(): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  await markAllNotificationsRead(await getDb(), user.id, new Date().toISOString());
  revalidatePath("/bookings");
}
