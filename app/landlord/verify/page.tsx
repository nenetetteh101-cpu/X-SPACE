import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import { LandlordHeader } from "@/components/landlord/header";
import { VerificationForm } from "@/components/landlord/verification-form";
import { buttonVariants } from "@/components/ui/button";
import { maskGhanaCard } from "@/lib/core/verification";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import { getLandlordVerification } from "@/lib/server/db/verification-repo";

export const metadata: Metadata = {
  title: "Verify your Ghana Card · X-Pace",
  description: "Confirm your identity to post homes on X-Pace.",
};

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "landlord") redirect("/dashboard");

  const query = await searchParams;
  const verification = await getLandlordVerification(await getDb(), user.id);
  const isVerified = verification?.verificationState === "verified";
  const firstName = user.name.split(" ")[0];

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <LandlordHeader firstName={firstName} />

      <section className="mx-auto max-w-4xl px-6 py-10">
        <Link
          href="/landlord"
          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to landlord hub
        </Link>

        <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">
              Identity check
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Verify your Ghana Card
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              To keep X-Pace safe, only verified landlords can publish homes.
              We check your Ghana Card number against the name on the card. Once
              verified, you can post as many homes as you like.
            </p>

            <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                Your number is stored securely and never shown in full.
              </li>
              <li className="flex items-start gap-2">
                <BadgeCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                Verification unlocks posting immediately in this build.
              </li>
            </ul>

            {query.next === "post" && !isVerified ? (
              <p className="mt-5 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
                Verify your Ghana Card to continue posting your home.
              </p>
            ) : null}
          </div>

          <div className="rounded-2xl border border-border/70 bg-card/70 p-6">
            {isVerified ? (
              <div>
                <p className="flex items-center gap-2 font-semibold text-primary">
                  <BadgeCheck className="size-5" aria-hidden />
                  You are verified
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {verification?.ghanaCardNumber
                    ? `Card on file: ${maskGhanaCard(verification.ghanaCardNumber)}`
                    : "Your Ghana Card is on file."}
                </p>
                {verification?.landlordCode ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Landlord code: {verification.landlordCode}
                  </p>
                ) : null}
                <Link
                  href="/landlord/post"
                  className={buttonVariants({
                    size: "lg",
                    className: "mt-5 w-full",
                  })}
                >
                  Post a home
                </Link>
              </div>
            ) : (
              <VerificationForm defaultName={user.name} />
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
