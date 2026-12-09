import Link from "next/link";
import { FileCheck2, MapPin, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { CardStack } from "@/components/welcome/card-stack";
import styles from "./home.module.css";

const features = [
  {
    icon: ShieldCheck,
    title: "Verified people",
    body: "Landlords and tenants confirm their identity with a Ghana Card before they can list or book.",
  },
  {
    icon: MapPin,
    title: "Rooms where you want",
    body: "Search by region, town or neighbourhood and see nearby schools, markets, water and power.",
  },
  {
    icon: FileCheck2,
    title: "Paperwork that holds up",
    body: "Digital tenancy agreements signed by both sides, with printable PDF receipts.",
  },
];

export default function HomePage() {
  return (
    <main
      className={`${styles.page} relative min-h-dvh overflow-hidden bg-background text-foreground`}
    >
      {/* Soft palette accents over the photo backdrop. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-32 top-10 -z-10 size-80 rounded-full bg-brand-200/40 blur-3xl dark:bg-brand-700/30"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-60 -z-10 size-72 rounded-full bg-brand-100/40 blur-3xl dark:bg-brand-800/40"
      />

      <header className="relative z-10 border-b border-border/60 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
              X
            </span>
            <span className="text-lg font-semibold tracking-tight">X-Pace</span>
          </Link>
          <nav className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/styleguide"
              className="hidden text-sm text-muted-foreground transition-colors hover:text-foreground sm:block"
            >
              Style guide
            </Link>
            <Link
              href="/login"
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              Log in
            </Link>
            <Link href="/signup" className={buttonVariants({ size: "sm" })}>
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-14 px-6 py-16 lg:grid-cols-2 lg:py-24">
        <div>
          <h1 className="max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            Secure A <span className="text-primary">SAFE X-PACE</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            X-Pace connects verified landlords and tenants, keeps room
            availability honest, and turns every rental into a clear, signed,
            printable agreement.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/dashboard" className={buttonVariants({ size: "lg" })}>
              Browse rentals
            </Link>
            <Link
              href="/signup"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              List your property
            </Link>
          </div>
          <dl className="mt-10 grid max-w-md grid-cols-2 gap-6 border-t border-border/70 pt-6">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Verified
              </dt>
              <dd className="mt-1 text-xl font-semibold">100%</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Flat fee
              </dt>
              <dd className="mt-1 text-xl font-semibold">GH₵50</dd>
            </div>
          </dl>
        </div>

        <div className="flex justify-center lg:justify-end">
          <CardStack />
        </div>
      </section>

      <section
        id="featured"
        className="relative z-10 mx-auto max-w-6xl px-6 pb-24"
      >
        <div className="grid gap-6 md:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="rounded-2xl border border-border/70 bg-card/80 p-6 shadow-sm backdrop-blur transition-colors hover:border-primary/40"
            >
              <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                <Icon className="size-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold tracking-tight">
                {title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <footer className="relative z-10 border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>X-Pace · Digital rental marketplace for Ghana</p>
          <p>Stock property photos for preview only.</p>
        </div>
      </footer>
    </main>
  );
}
