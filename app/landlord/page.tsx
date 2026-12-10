import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, PlusCircle, ShieldAlert } from "lucide-react";
import { AiChatLauncher } from "@/components/ai/ai-chat-launcher";
import { HomeCard } from "@/components/homes/home-card";
import { LandlordHeader } from "@/components/landlord/header";
import { buttonVariants } from "@/components/ui/button";
import type { RoomState } from "@/lib/core/workflows";
import {
  maskGhanaCard,
  verificationLabel,
} from "@/lib/core/verification";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import {
  listRoomsByLandlord,
  roomToHomeListing,
} from "@/lib/server/db/rooms";
import { getLandlordVerification } from "@/lib/server/db/verification-repo";

export const metadata: Metadata = {
  title: "Landlord hub · X-Pace",
  description: "Verify your Ghana Card and post homes for rent.",
};

const ROOM_STATE_LABEL: Record<RoomState, string> = {
  draft: "Draft",
  available: "Available",
  on_request: "Under request",
  reserved: "Reserved",
  booked: "Booked",
  occupied: "Occupied",
  unavailable: "Unavailable",
};

export default async function LandlordPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string; posted?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "landlord") redirect("/dashboard");

  const query = await searchParams;
  const db = await getDb();
  const [verification, rooms] = await Promise.all([
    getLandlordVerification(db, user.id),
    listRoomsByLandlord(db, user.id),
  ]);

  const isVerified = verification?.verificationState === "verified";
  const firstName = user.name.split(" ")[0];
  const liveCount = rooms.filter(
    (room) => room.state !== "draft" && room.state !== "unavailable",
  ).length;

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <LandlordHeader firstName={firstName} />

      <section className="mx-auto max-w-5xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">
              Landlord hub · {user.name}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Your listings
            </h1>
          </div>
          {isVerified ? (
            <Link
              href="/landlord/post"
              className={buttonVariants({ size: "md" })}
            >
              <PlusCircle className="size-4" aria-hidden />
              Post a home
            </Link>
          ) : null}
        </div>

        {query.verified === "1" ? (
          <p
            role="status"
            className="mt-4 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary"
          >
            Your Ghana Card is verified. You can now post a home.
          </p>
        ) : null}
        {query.posted === "1" ? (
          <p
            role="status"
            className="mt-4 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary"
          >
            Your home is live. Tenants can now request it.
          </p>
        ) : null}

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="rounded-2xl border border-border/70 bg-card/70 p-5">
            <div className="flex items-start gap-3">
              {isVerified ? (
                <BadgeCheck className="mt-0.5 size-5 text-primary" aria-hidden />
              ) : (
                <ShieldAlert
                  className="mt-0.5 size-5 text-muted-foreground"
                  aria-hidden
                />
              )}
              <div>
                <p className="font-semibold">
                  {verificationLabel(
                    verification?.verificationState ?? "unverified",
                  )}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {isVerified
                    ? "Your identity is confirmed. You can publish homes."
                    : "Verify your Ghana Card before posting a home."}
                </p>
                {verification?.ghanaCardNumber ? (
                  <p className="mt-2 font-mono text-xs text-muted-foreground">
                    {maskGhanaCard(verification.ghanaCardNumber)}
                  </p>
                ) : null}
                {verification?.landlordCode ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Landlord code: {verification.landlordCode}
                  </p>
                ) : null}
              </div>
            </div>

            {!isVerified ? (
              <Link
                href="/landlord/verify"
                className={buttonVariants({
                  size: "md",
                  className: "mt-4 w-full",
                })}
              >
                Verify with Ghana Card
              </Link>
            ) : null}
          </div>

          <div className="rounded-2xl border border-border/70 bg-card/70 p-5">
            <p className="text-sm text-muted-foreground">Portfolio</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
              {liveCount}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {liveCount === 1 ? "live listing" : "live listings"} ·{" "}
              {rooms.length} total
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Bring more homes to X-Pace and reach verified tenants across Ghana.
            </p>
          </div>
        </div>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">
          Posted homes
        </h2>

        {rooms.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-border/70 bg-card/60 p-8 text-center text-sm text-muted-foreground">
            {isVerified
              ? "You have not posted a home yet. Use “Post a home” to add your first listing."
              : "Verify your Ghana Card to post your first home."}
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <div key={room.id} className="flex flex-col">
                <Link
                  href={`/homes/${room.id}`}
                  className="block rounded-3xl transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:-translate-y-0.5"
                >
                  <HomeCard home={roomToHomeListing(room)} />
                </Link>
                <span className="mt-2 self-start rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                  {ROOM_STATE_LABEL[room.state] ?? room.state}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <AiChatLauncher />
    </main>
  );
}
