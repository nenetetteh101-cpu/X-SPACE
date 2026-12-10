import { buttonVariants } from "@/components/ui/button";
import type { NotificationRecord } from "@/lib/server/db/notifications-repo";
import { markNotificationsReadAction } from "@/lib/server/notifications/actions";

const timestampFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

function timestamp(iso: string): string {
  return timestampFormatter.format(new Date(iso));
}

export function RentReminderPanel({
  notifications,
  unreadCount,
}: {
  notifications: NotificationRecord[];
  unreadCount: number;
}) {
  if (notifications.length === 0) return null;

  return (
    <section className="mt-6 rounded-2xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold">Rent reminders</h2>
          <p className="text-xs text-muted-foreground">
            {unreadCount > 0
              ? `${unreadCount} unread · sent every 3 months of your tenancy`
              : "Sent every 3 months of your tenancy"}
          </p>
        </div>
        {unreadCount > 0 ? (
          <form action={markNotificationsReadAction}>
            <button
              type="submit"
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              Mark all read
            </button>
          </form>
        ) : null}
      </div>

      <ul className="mt-3 space-y-2">
        {notifications.map((notification) => (
          <li
            key={notification.id}
            className="rounded-xl border border-border/70 bg-card/70 p-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              {notification.readAt === null ? (
                <span
                  className="size-2 rounded-full bg-primary"
                  aria-label="Unread"
                />
              ) : null}
              <p className="font-medium">{notification.title}</p>
              <span className="ml-auto text-[11px] text-muted-foreground">
                {timestamp(notification.createdAt)}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {notification.body}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
