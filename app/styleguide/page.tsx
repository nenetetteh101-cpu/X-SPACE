import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const semanticColors = [
  { name: "background", cls: "bg-background" },
  { name: "foreground", cls: "bg-foreground" },
  { name: "card", cls: "bg-card" },
  { name: "primary", cls: "bg-primary" },
  { name: "secondary", cls: "bg-secondary" },
  { name: "muted", cls: "bg-muted" },
  { name: "accent", cls: "bg-accent" },
  { name: "destructive", cls: "bg-destructive" },
  { name: "success", cls: "bg-success" },
  { name: "warning", cls: "bg-warning" },
  { name: "border", cls: "bg-border" },
  { name: "ring", cls: "bg-ring" },
];

const brandScale = [
  { step: 50, cls: "bg-brand-50" },
  { step: 100, cls: "bg-brand-100" },
  { step: 200, cls: "bg-brand-200" },
  { step: 300, cls: "bg-brand-300" },
  { step: 400, cls: "bg-brand-400" },
  { step: 500, cls: "bg-brand-500" },
  { step: 600, cls: "bg-brand-600" },
  { step: 700, cls: "bg-brand-700" },
  { step: 800, cls: "bg-brand-800" },
  { step: 900, cls: "bg-brand-900" },
  { step: 950, cls: "bg-brand-950" },
];

const radii = [
  { name: "sm", cls: "rounded-sm" },
  { name: "md", cls: "rounded-md" },
  { name: "lg", cls: "rounded-lg" },
  { name: "xl", cls: "rounded-xl" },
  { name: "2xl", cls: "rounded-2xl" },
  { name: "full", cls: "rounded-full" },
];

const shadows = [
  { name: "xs", cls: "shadow-xs" },
  { name: "sm", cls: "shadow-sm" },
  { name: "md", cls: "shadow-md" },
  { name: "lg", cls: "shadow-lg" },
  { name: "xl", cls: "shadow-xl" },
];

const spacing = [
  { name: "1", cls: "w-1" },
  { name: "2", cls: "w-2" },
  { name: "3", cls: "w-3" },
  { name: "4", cls: "w-4" },
  { name: "6", cls: "w-6" },
  { name: "8", cls: "w-8" },
  { name: "12", cls: "w-12" },
  { name: "16", cls: "w-16" },
];

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export default function StyleGuidePage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
              X
            </span>
            <div>
              <p className="text-sm font-semibold leading-none">X-Pace</p>
              <p className="text-xs text-muted-foreground">Style guide v0.1</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-6 py-16">
        <div className="space-y-3">
          <Badge variant="primary">Design foundation</Badge>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Styling logic
          </h1>
          <p className="max-w-2xl text-muted-foreground">
            Primitives feed semantic tokens, semantic tokens feed Tailwind
            utilities, and components only consume semantic utilities. Change a
            value at the top and the whole product follows.
          </p>
        </div>

        <Section
          title="Semantic colors"
          description="Purpose-based tokens. The product ships in a fixed dark theme."
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {semanticColors.map((c) => (
              <div
                key={c.name}
                className="overflow-hidden rounded-lg border border-border bg-card"
              >
                <div className={`h-14 w-full ${c.cls}`} />
                <div className="px-3 py-2">
                  <p className="text-sm font-medium">{c.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {c.cls}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Brand scale"
          description="Raw primitives. Swap these eleven values to re-brand the entire product."
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {brandScale.map((s) => (
              <div key={s.step} className="overflow-hidden rounded-lg border border-border">
                <div className={`h-16 ${s.cls}`} />
                <div className="flex items-center justify-between px-3 py-1.5">
                  <span className="text-sm font-medium">{s.step}</span>
                  <span className="text-xs text-muted-foreground">brand</span>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Typography"
          description="System sans stack by default — swap for a licensed brand typeface."
        >
          <div className="space-y-4 rounded-xl border border-border bg-card p-6">
            <h1 className="text-5xl font-semibold tracking-tight">
              Heading 1
            </h1>
            <h2 className="text-4xl font-semibold tracking-tight">
              Heading 2
            </h2>
            <h3 className="text-3xl font-semibold tracking-tight">
              Heading 3
            </h3>
            <h4 className="text-2xl font-semibold tracking-tight">
              Heading 4
            </h4>
            <p className="text-base leading-7">
              Body — the quick brown fox jumps over the lazy dog. Use this size
              for the majority of reading content.
            </p>
            <p className="text-sm text-muted-foreground">
              Small / muted — supporting text, captions and metadata.
            </p>
            <p className="font-mono text-sm">Mono — XPLD-2026-008521</p>
          </div>
        </Section>

        <Section title="Radius" description="Driven by a single --radius knob.">
          <div className="flex flex-wrap gap-4">
            {radii.map((r) => (
              <div key={r.name} className="text-center">
                <div
                  className={`grid size-20 place-items-center border border-border bg-muted text-xs font-medium ${r.cls}`}
                >
                  {r.name}
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Elevation" description="Shadow scale for surfaces and overlays.">
          <div className="flex flex-wrap gap-6">
            {shadows.map((s) => (
              <div key={s.name} className="text-center">
                <div
                  className={`grid size-20 place-items-center rounded-xl bg-card text-xs font-medium ${s.cls}`}
                >
                  {s.name}
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Spacing"
          description="4px base unit — Tailwind's default scale."
        >
          <div className="space-y-2">
            {spacing.map((s) => (
              <div key={s.name} className="flex items-center gap-4">
                <span className="w-10 font-mono text-xs text-muted-foreground">
                  {s.name}
                </span>
                <div className={`h-4 ${s.cls} rounded-sm bg-primary`} />
              </div>
            ))}
          </div>
        </Section>

        <Section title="Buttons" description="Variants and sizes share one base style.">
          <div className="space-y-8 rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive">Destructive</Button>
              <Button variant="link">Link</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
              <Button size="icon" aria-label="Icon button">
                +
              </Button>
              <Button disabled>Disabled</Button>
            </div>
          </div>
        </Section>

        <Section title="Badges & inputs">
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4 rounded-xl border border-border bg-card p-6">
              <div className="flex flex-wrap gap-2">
                <Badge variant="primary">Verified</Badge>
                <Badge variant="success">Available</Badge>
                <Badge variant="warning">On request</Badge>
                <Badge variant="destructive">Booked</Badge>
                <Badge variant="gold">X-Pert</Badge>
                <Badge variant="secondary">Draft</Badge>
                <Badge variant="outline">Outline</Badge>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="demo-email">
                  Email
                </label>
                <Input id="demo-email" placeholder="you@example.com" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium" htmlFor="demo-disabled">
                  Disabled
                </label>
                <Input id="demo-disabled" placeholder="Not editable" disabled />
              </div>
            </div>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>2-bedroom apartment</CardTitle>
                  <Badge variant="success">Available</Badge>
                </div>
                <CardDescription>
                  Kumasi · Kejetia · verified landlord
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-2xl font-semibold">
                  GH₵1,050
                  <span className="text-sm font-normal text-muted-foreground">
                    {" "}
                    / month
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Near market, school and hospital. Water and electricity
                  connected.
                </p>
                <div className="flex gap-2">
                  <Button size="sm">Request room</Button>
                  <Button size="sm" variant="outline">
                    View details
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </Section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-6 py-8 text-sm text-muted-foreground">
          X-Pace design foundation · tokens live in{" "}
          <code className="font-mono text-foreground">app/globals.css</code>
        </div>
      </footer>
    </div>
  );
}
