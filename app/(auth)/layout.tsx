import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./auth.module.css";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main
      className={`${styles.page} relative flex min-h-dvh flex-col overflow-hidden bg-background text-foreground`}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 top-0 -z-10 size-96 rounded-full bg-brand-700/30 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 bottom-0 -z-10 size-96 rounded-full bg-brand-800/40 blur-3xl"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
            X
          </span>
          <span className="text-lg font-semibold tracking-tight">X-Pace</span>
        </Link>
        <Link
          href="/"
          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          Back to home
        </Link>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center px-6 py-10">
        {children}
      </div>

      <footer className="relative z-10 pb-6 text-center text-xs text-muted-foreground">
        X-Pace · Digital rental marketplace for Ghana
      </footer>
    </main>
  );
}
