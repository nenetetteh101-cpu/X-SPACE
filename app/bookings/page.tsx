import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { AiChatLauncher } from "@/components/ai/ai-chat-launcher";
import { RentCountdown } from "@/components/bookings/rent-countdown";
import { RentReminderPanel } from "@/components/bookings/rent-reminder-panel";
import { formatGhs } from "@/lib/core/money";
import type { BookingState } from "@/lib/core/workflows";
import {
  acceptBookingAction,
  cancelBookingAction,
  payBookingAction,
  rejectBookingAction,
} from "@/lib/server/bookings/actions";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import {
  listBookingsForUser,
  type BookingView,
} from "@/lib/server/db/bookings-repo";
import {
  countUnreadNotifications,
  listNotificationsForUser,
} from "@/lib/server/db/notifications-repo";
import { sendDueRentReminders } from "@/lib/server/notifications/rent-reminders";

export const metadata: Metadata = {
  title: "My bookings · X-Pace",
};

function ghs(minor: number): string {
  return `GH₵${Number(formatGhs(minor)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const STATE_LABEL: Record<BookingState, string> = {
  requested: "Requested",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
  cancelled: "Cancelled",
  agreement_pending: "Agreement ready",
  signed: "Signed",
  payment_pending: "Payment pending",
  confirmed: "Confirmed",
  active: "Active",
  completed: "Completed",
  disputed: "Disputed",
};

const STATE_STYLE: Record<BookingState, string> = {
  requested: "bg-accent text-accent-foreground",
  accepted: "bg-accent text-accent-foreground",
  agreement_pending: "bg-primary/15 text-primary",
  signed: "bg-primary/15 text-primary",
  payment_pending: "bg-primary/15 text-primary",
  confirmed: "bg-primary text-primary-foreground",
  active: "bg-primary text-primary-foreground",
  completed: "bg-primary text-primary-foreground",
  rejected: "bg-destructive/15 text-destructive-foreground",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
  disputed: "bg-destructive/15 text-destructive-foreground",
};

const CANCELLABLE: BookingState[] = [
  "requested",
  "accepted",
  "agreement_pending",
  "signed",
  "payment_pending",
];

const PAYABLE: BookingState[] = ["agreement_pending", "signed"];

const FLASH: Record<string, string> = {
  requested: "Booking requested. The landlord has 15 minutes to respond.",
  accepted: "Booking accepted. The agreement is ready for payment.",
  rejected: "Booking rejected.",
  cancelled: "Booking cancelled.",
  paid: "Payment received. Your tenancy is confirmed.",
};

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    requested?: string;
    accepted?: string;
    rejected?: string;
    cancelled?: string;
    paid?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const query = await searchParams;
  const db = await getDb();

  // The daily cron is the primary scheduler; this sweep makes reminders show up
  // immediately in local development and on the tenant's first visit of the day.
  if (user.role === "tenant") {
    await sendDueRentReminders(db, new Date(), { userId: user.id });
  }

  const [bookings, notifications, unreadCount] = await Promise.all([
    listBookingsForUser(db, user.id),
    listNotificationsForUser(db, user.id),
    countUnreadNotifications(db, user.id),
  ]);
  const flashKey = Object.keys(FLASH).find((key) => query[key as keyof typeof query]);

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border/70 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/dashboard" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
              X
            </span>
            <span className="text-lg font-semibold tracking-tight">X-Pace</span>
          </Link>
          <nav className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              Browse homes
            </Link>
            {user.role === "landlord" ? (
              <Link
                href="/landlord"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Landlord hub
              </Link>
            ) : null}
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <p className="text-sm text-muted-foreground">Dashboard · {user.role}</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          My bookings
        </h1>

        {query.error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive-foreground"
          >
            {query.error}
          </p>
        ) : null}

        {!query.error && flashKey ? (
          <p
            role="status"
            className="mt-4 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary"
          >
            {FLASH[flashKey]}
          </p>
        ) : null}

        <RentReminderPanel
          notifications={notifications}
          unreadCount={unreadCount}
        />

        {bookings.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-border/70 bg-card/60 p-10 text-center">
            <p className="text-sm text-muted-foreground">
              You have no bookings yet.
            </p>
            <Link
              href="/dashboard"
              className={buttonVariants({ size: "sm", className: "mt-4" })}
            >
              Browse homes
            </Link>
          </div>
        ) : (
          <ul className="mt-6 space-y-4">
            {bookings.map((booking) => (
              <BookingRow
                key={booking.id}
                booking={booking}
                userId={user.id}
              />
            ))}
          </ul>
        )}
      </section>

      <AiChatLauncher />
    </main>
  );
}

function BookingRow({
  booking,
  userId,
}: {
  booking: BookingView;
  userId: string;
}) {
  const isLandlord = booking.landlordId === userId;
  const canAccept = isLandlord && booking.state === "requested";
  const canPay =
    !isLandlord &&
    booking.tenantId === userId &&
    PAYABLE.includes(booking.state);
  const canCancel = CANCELLABLE.includes(booking.state);

  return (
    <li className="rounded-2xl border border-border/70 bg-card/70 p-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={booking.roomImageUrl}
            alt={booking.roomTitle}
            className="size-full object-cover"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE_STYLE[booking.state]}`}
            >
              {STATE_LABEL[booking.state]}
            </span>
            {booking.paymentState ? (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                Payment: {booking.paymentState}
              </span>
            ) : null}
          </div>

          <h2 className="mt-2 truncate font-semibold">{booking.roomTitle}</h2>
          <p className="text-sm text-muted-foreground">
            {booking.roomLocation} · {booking.months} months ·{" "}
            {ghs(booking.roomMonthlyRentMinor)}/mo
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {isLandlord
              ? `Tenant: ${booking.tenantName}`
              : `Landlord: ${booking.landlordName}`}
          </p>
        </div>
      </div>

      {booking.tenancyStartAt && booking.tenancyEndAt ? (
        <div className="mt-4">
          <RentCountdown
            startsAt={booking.tenancyStartAt}
            endsAt={booking.tenancyEndAt}
          />
        </div>
      ) : null}

      {(canAccept || canPay || canCancel) && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
          {canAccept ? (
            <>
              <form action={acceptBookingAction}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <button
                  type="submit"
                  className={buttonVariants({ size: "sm" })}
                >
                  Accept
                </button>
              </form>
              <form action={rejectBookingAction}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <button
                  type="submit"
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                >
                  Reject
                </button>
              </form>
            </>
          ) : null}

          {canPay ? (
            <form
              action={payBookingAction}
              className="flex flex-wrap items-center gap-2"
            >
              <input type="hidden" name="bookingId" value={booking.id} />
              <select
                name="method"
                defaultValue="momo"
                className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
              >
                <option value="momo">Mobile money</option>
                <option value="bank">Bank transfer</option>
              </select>
              <button type="submit" className={buttonVariants({ size: "sm" })}>
                Pay now
              </button>
            </form>
          ) : null}

          {canCancel ? (
            <form action={cancelBookingAction} className="ml-auto">
              <input type="hidden" name="bookingId" value={booking.id} />
              <button
                type="submit"
                className={buttonVariants({ size: "sm", variant: "ghost" })}
              >
                Cancel
              </button>
            </form>
          ) : null}
        </div>
      )}
    </li>
  );
}
