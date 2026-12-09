import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BedDouble, Bath, MapPin, ShieldCheck } from "lucide-react";
import { AiChatLauncher } from "@/components/ai/ai-chat-launcher";
import { buttonVariants } from "@/components/ui/button";
import { formatGhs } from "@/lib/core/money";
import { computeQuote } from "@/lib/core/pricing";
import { requestBookingAction } from "@/lib/server/bookings/actions";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import { getRoom } from "@/lib/server/db/rooms";

export const metadata: Metadata = {
  title: "Home details · X-Pace",
};

function ghs(minor: number): string {
  return `GH₵${Number(formatGhs(minor)).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const STATE_LABEL: Record<string, string> = {
  draft: "not published",
  available: "available",
  on_request: "under request",
  reserved: "reserved",
  booked: "booked",
  occupied: "occupied",
  unavailable: "unavailable",
};

export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const { error } = await searchParams;
  const db = await getDb();
  const room = await getRoom(db, id);
  if (!room) notFound();

  const quote = computeQuote({
    baseMonthlyRentMinor: room.monthlyRentMinor,
    months: 12,
  });
  const isTenant = user.role === "tenant";
  const isAvailable = room.state === "available";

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
          <Link
            href="/bookings"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            My bookings
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-6 py-8">
        <Link
          href="/dashboard"
          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to homes
        </Link>

        {error ? (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive-foreground"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-4 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="overflow-hidden rounded-3xl border border-border/70 bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={room.imageUrl}
                alt={room.imageAlt || room.title}
                className="aspect-[4/3] w-full object-cover"
              />
            </div>

            <p className="mt-6 text-xs font-semibold uppercase tracking-[0.08em] text-primary">
              {room.category} · {room.region}
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              {room.title}
            </h1>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-4" aria-hidden />
              {room.location}
            </p>

            <div className="mt-5 flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <BedDouble className="size-4" aria-hidden />
                {room.beds} {room.beds === 1 ? "bed" : "beds"}
              </span>
              <span className="flex items-center gap-1.5">
                <Bath className="size-4" aria-hidden />
                {room.baths} {room.baths === 1 ? "bath" : "baths"}
              </span>
            </div>

            <p className="mt-5 max-w-prose text-sm leading-relaxed text-muted-foreground">
              {room.description || "No description provided yet."}
            </p>

            <div className="mt-6 rounded-2xl border border-border/70 bg-card/60 p-4 text-sm">
              <p className="flex items-center gap-2 font-medium">
                <ShieldCheck className="size-4 text-primary" aria-hidden />
                Held securely until you move in
              </p>
              <p className="mt-2 text-muted-foreground">
                Landlord: {room.landlordName}
                {room.landlordCode ? ` · ${room.landlordCode}` : ""}
              </p>
            </div>
          </div>

          <aside className="h-fit rounded-3xl border border-border/70 bg-card/80 p-6 lg:sticky lg:top-24">
            <p className="text-sm text-muted-foreground">Monthly rent</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
              {ghs(quote.tenantMonthlyRentMinor)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Includes the X-Pace service markup.
            </p>

            <dl className="mt-5 space-y-2 border-t border-border/70 pt-4 text-sm">
              <Row label="Advance (50%)" value={ghs(quote.advanceDueMinor)} />
              <Row label="Balance later" value={ghs(quote.balanceDueMinor)} />
              <Row label="Tenant fee" value={ghs(quote.tenantFeeMinor)} />
              <Row
                label="Total payable"
                value={ghs(quote.tenantPayableTotalMinor)}
                strong
              />
            </dl>
            <p className="mt-1 text-xs text-muted-foreground">
              For a 12-month tenancy. Due upfront: {ghs(quote.upfrontDueMinor)}.
            </p>

            {!isAvailable ? (
              <p className="mt-6 rounded-xl border border-border/70 bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
                This home is currently {STATE_LABEL[room.state] ?? room.state}.
              </p>
            ) : !isTenant ? (
              <p className="mt-6 rounded-xl border border-border/70 bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
                Switch to a tenant account to request this booking.
              </p>
            ) : (
              <form action={requestBookingAction} className="mt-6 space-y-3">
                <input type="hidden" name="roomId" value={room.id} />
                <label className="block text-sm">
                  <span className="text-muted-foreground">Tenancy length</span>
                  <select
                    name="months"
                    defaultValue="12"
                    className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  >
                    <option value="6">6 months</option>
                    <option value="12">12 months</option>
                    <option value="18">18 months</option>
                    <option value="24">24 months</option>
                  </select>
                </label>
                <button
                  type="submit"
                  className={buttonVariants({ size: "lg", className: "w-full" })}
                >
                  Request this home
                </button>
                <p className="text-center text-xs text-muted-foreground">
                  The room is held for 15 minutes while the landlord reviews.
                </p>
              </form>
            )}
          </aside>
        </div>
      </div>

      <AiChatLauncher />
    </main>
  );
}

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-semibold" : undefined}>{value}</dd>
    </div>
  );
}
