"use client";

import { useEffect, useState } from "react";
import {
  formatTimeRemaining,
  progressPercent,
  timeRemaining,
  totalDays,
} from "@/lib/core/dates";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function shortDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function RentCountdown({
  startsAt,
  endsAt,
}: {
  startsAt: string;
  endsAt: string;
}) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  const currentMs = now ?? startMs;
  const remaining = timeRemaining(new Date(currentMs), new Date(endMs));
  const percent = progressPercent(
    new Date(startMs),
    new Date(endMs),
    new Date(currentMs),
  );
  const days = totalDays(remaining);
  const clock = `${pad(remaining.hours)}:${pad(remaining.minutes)}:${pad(
    remaining.seconds,
  )}`;

  const label =
    now === null
      ? "Calculating time left…"
      : remaining.expired
        ? "Tenancy ended"
        : `${formatTimeRemaining(remaining)} left`;

  return (
    <div className="rounded-xl border border-primary/25 bg-primary/5 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Rent countdown
        </p>
        <p className="text-[11px] text-muted-foreground">
          {shortDate(startsAt)} → {shortDate(endsAt)}
        </p>
      </div>

      <p
        className={`mt-1 text-lg font-semibold ${
          remaining.expired ? "text-muted-foreground" : "text-primary"
        }`}
      >
        {label}
      </p>

      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Tenancy progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${percent.toFixed(2)}%` }}
        />
      </div>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>{Math.round(percent)}% of the tenancy elapsed</span>
        {now !== null && !remaining.expired ? (
          <span className="font-mono tabular-nums">
            {days} {days === 1 ? "day" : "days"} · {clock}
          </span>
        ) : null}
      </div>
    </div>
  );
}
