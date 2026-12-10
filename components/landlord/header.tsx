import Link from "next/link";
import { logoutAction } from "@/lib/server/auth/actions";

export function LandlordHeader({ firstName }: { firstName: string }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border/70 bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
        <Link href="/" className="flex items-center gap-3">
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
            Homes
          </Link>
          <Link
            href="/bookings"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            My bookings
          </Link>
          <Link
            href="/landlord"
            className="text-sm font-medium text-foreground"
          >
            Landlord
          </Link>
          <span className="hidden text-sm text-muted-foreground sm:block">
            Hi, {firstName}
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
  );
}
