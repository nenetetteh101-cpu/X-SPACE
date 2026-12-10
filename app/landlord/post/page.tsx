import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, MapPin, ShieldCheck } from "lucide-react";
import { LandlordHeader } from "@/components/landlord/header";
import { ListingForm } from "@/components/landlord/listing-form";
import { getCurrentUser } from "@/lib/server/auth/context";
import { getDb } from "@/lib/server/db/client";
import { getLandlordVerification } from "@/lib/server/db/verification-repo";

export const metadata: Metadata = {
  title: "Post a home · X-Pace",
  description: "Publish a rental home to verified tenants across Ghana.",
};

export default async function PostListingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "landlord") redirect("/dashboard");

  const verification = await getLandlordVerification(await getDb(), user.id);
  if (verification?.verificationState !== "verified") {
    redirect("/landlord/verify?next=post");
  }

  const firstName = user.name.split(" ")[0];

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <LandlordHeader firstName={firstName} />

      <section className="mx-auto max-w-5xl px-6 py-10">
        <Link
          href="/landlord"
          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Back to landlord hub
        </Link>

        <div className="mt-4 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">
              New listing
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Post a home
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Add the details tenants need to choose your home. It goes live
              immediately.
            </p>

            <div className="mt-6 rounded-2xl border border-border/70 bg-card/70 p-6">
              <ListingForm />
            </div>
          </div>

          <aside className="h-fit space-y-4 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-primary">
                <BadgeCheck className="size-4" aria-hidden />
                Verified landlord
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {verification?.landlordCode
                  ? `Your listings show ${verification.landlordCode}.`
                  : "Your listings show a verified landlord badge."}
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/60 p-4 text-sm">
              <p className="flex items-center gap-2 font-medium">
                <MapPin className="size-4 text-primary" aria-hidden />
                Good listings get more requests
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-muted-foreground">
                <li>Use a clear title with the bedroom count and area.</li>
                <li>Describe what is included: water, power, parking.</li>
                <li>Set a realistic monthly rent in Ghana cedis.</li>
                <li>Add a photo URL or keep the stock image.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card/60 p-4 text-sm">
              <p className="flex items-center gap-2 font-medium">
                <ShieldCheck className="size-4 text-primary" aria-hidden />
                You stay in control
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Requests are held for 15 minutes while you review. Payments are
                held until the tenancy is confirmed.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
