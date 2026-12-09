# X-Pace — Styling Logic

This document explains how styling works in the X-Pace app so anyone can extend
it without guessing. The whole system lives in:

- `app/globals.css` — tokens + theme mapping + base styles
- `lib/utils.ts` — the `cn()` class-merge helper
- `components/ui/*` — reusable primitives built on tokens
- `app/styleguide/page.tsx` — live reference (`/styleguide`)

## The cascade (four layers)

```
Layer 1  PRIMITIVES      raw colors/values  (:root: --brand-*, --gold-*)
   │
   ▼
Layer 2  SEMANTIC        purpose tokens      (--primary, --muted, --border ...)
   │                     themed in :root (light) and .dark (dark)
   ▼
Layer 3  THEME MAPPING   @theme inline       (--color-primary → bg-primary ...)
   │
   ▼
Layer 4  BASE            element defaults    (body, focus ring, selection)
   │
   ▼
COMPONENTS               consume semantic utilities only
```

## The one rule

**Components never use raw values.** For example:

- ✅ `className="bg-primary text-primary-foreground"`
- ✅ `className="text-muted-foreground"`
- ❌ `className="bg-[#2563eb] text-white"`
- ❌ `style={{ color: "#2563eb" }}`

If you need a new color, add it as a semantic token first.

## Changing the brand

Everything is driven from `:root` in `app/globals.css`:

1. Replace the `--brand-50 … --brand-950` scale.
2. (Optional) adjust `--gold-*` accent.
3. (Optional) tweak `--radius` — the whole radius scale derives from it.

Semantic tokens such as `--primary` already point at the brand scale, so the
product re-brands in one place. Dark mode overrides live in the `.dark` block.

## Semantic tokens

| Token | Utility examples | Use for |
|---|---|---|
| `--background` | `bg-background` | Page surface |
| `--foreground` | `text-foreground` | Default text |
| `--card` | `bg-card` | Cards, panels |
| `--primary` | `bg-primary` / `text-primary` | Main actions, brand |
| `--secondary` | `bg-secondary` | Alternate surfaces |
| `--muted` / `--muted-foreground` | `bg-muted` / `text-muted-foreground` | Subtle surfaces / helper text |
| `--accent` | `bg-accent` | Hover surfaces |
| `--destructive` | `bg-destructive` | Errors, danger |
| `--success` | `bg-success` | Available, paid |
| `--warning` | `bg-warning` | On request, attention |
| `--border` / `--input` | `border-border` | Borders, fields |
| `--ring` | `ring-ring` | Focus rings |

## Theme

The product ships in a **fixed dark theme**. The `.dark` class is set on
`<html>` in `app/layout.tsx`, so the dark overrides in `globals.css` always apply.
There is no light mode or theme toggle. Light-mode values are kept in `:root`
only as the base layer that `.dark` overrides.

## Adding a component

Most components are config-driven with `class-variance-authority` (CVA) so
variants stay consistent. Follow the shape of `components/ui/button.tsx`:

1. Define a `cva(...)` base + `variants`.
2. Wrap with `cn(baseVariants({ variant, className }))`.
3. Export the component and, if useful, the `variants` function.
4. Only use semantic utilities.

## Conventions

- Spacing: Tailwind 4px scale (`gap-2`, `p-6` …).
- Radius: `rounded-lg` default; `rounded-full` for pills/avatars.
- Type: tracking-tight for headings, leading-7 for body.
- Focus: never remove focus styles; the base layer provides a visible ring.
- Motion: short (`200ms`) color transitions only; respect reduced motion when
  adding animation.
- Responsive: mobile-first; test at `sm / md / lg / xl`.

## Accessibility

- Semantic HTML first; label every input.
- Maintain contrast for text on `primary`, `destructive`, etc. (light + dark).
- Keep the focus ring visible on all interactive elements.
