import { getDb } from "@/lib/server/db/client";
import { sendDueRentReminders } from "@/lib/server/notifications/rent-reminders";

export const dynamic = "force-dynamic";

/**
 * Daily Vercel cron target (see vercel.json). Vercel sends
 * `Authorization: Bearer $CRON_SECRET` when the variable is configured.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return Response.json(
        { error: "CRON_SECRET is not configured" },
        { status: 503 },
      );
    }
  } else if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const result = await sendDueRentReminders(await getDb());
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error("[rent-reminders] sweep failed", error);
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "rent reminder sweep failed",
      },
      { status: 500 },
    );
  }
}
