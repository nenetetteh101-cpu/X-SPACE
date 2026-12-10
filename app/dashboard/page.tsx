import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AiChatLauncher } from "@/components/ai/ai-chat-launcher";
import { HomeCard } from "@/components/homes/home-card";
import { logoutAction } from "@/lib/server/auth/actions";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import { listRooms, roomToHomeListing } from "@/lib/server/db/rooms";

export const metadata: Metadata = {
  title: "Homes · Dashboard · X-Pace",
  description: "Browse homes available to rent across Ghana.",
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const firstName = user.name.split(" ")[0];
  const db = await getDb();
  const rooms = await listRooms(db);

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border/70 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
              X
            </span>
            <span className="text-lg font-semibold tracking-tight">X-Pace</span>
          </Link>
          <nav className="flex items-center gap-4">
            <Link
              href="/bookings"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              My bookings
            </Link>
            {user.role === "landlord" ? (
              <Link
                href="/landlord"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Landlord hub
              </Link>
            ) : null}
            <span className="hidden text-sm text-muted-foreground sm:block">
              Hi, {firstName}
            </span>
            <span
              aria-hidden
              className="grid size-9 place-items-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground"
            >
              {firstName.charAt(0).toUpperCase()}
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Log out
              </button>
            </form>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted-foreground">
              Dashboard · {user.role}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Homes
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            {rooms.length} {rooms.length === 1 ? "home" : "homes"} available
          </p>
        </div>

        {rooms.length === 0 ? (
          <p className="mt-10 rounded-2xl border border-border/70 bg-card/60 p-8 text-center text-sm text-muted-foreground">
            No homes are listed right now. Check back soon.
          </p>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rooms.map((room) => (
              <Link
                key={room.id}
                href={`/homes/${room.id}`}
                className="block rounded-3xl transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:-translate-y-0.5"
              >
                <HomeCard home={roomToHomeListing(room)} />
              </Link>
            ))}
          </div>
        )}
      </section>

      <AiChatLauncher />
    </main>
  );
}
