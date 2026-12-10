# Deploying X-Pace (Vercel + Neon)

X-Pace stores all data in **Neon Postgres** and talks to it over HTTP with
`@neondatabase/serverless`. That makes it a good fit for Vercel's serverless
runtime: no filesystem, no persistent volume, and safe across many instances.

## 1. Create the database (Neon)

1. Sign up at <https://neon.tech> and create a project (the free tier is fine).
2. In the project dashboard, copy the **pooled** connection string
   (`postgresql://user:password@...-pooler.../dbname?sslmode=require`).
3. Keep it handy — this is `DATABASE_URL`.

The app applies `db/schema.sql` automatically on first request, so there is no
migration step to run before deploying. You can also apply it manually:

```bash
DATABASE_URL="postgresql://..." npm run db:push
```

## 2. Connect the repository to Vercel

- Import the correct GitHub repo: **`nenetetteh101-cpu/X-SPACE`**.
  (An earlier Vercel project was pointed at `x_space` — a different repo — which
  is why deployments did not contain the latest code.)
- Framework preset: **Next.js** (auto-detected).
- Build command: `npm run build` · Output: `.next` (defaults).
- Install command: `npm install` (defaults).

## 3. Environment variables

Set these in **Vercel → Project → Settings → Environment Variables** (Production,
and Preview if you want previews to work):

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | Neon pooled connection string |
| `AUTH_SECRET` | yes | 32+ random bytes; generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NVIDIA_API_KEY` | for AI | NVIDIA NIM key from <https://build.nvidia.com> |
| `NVIDIA_MODEL` | no | Defaults to `nvidia/nemotron-3.5-bolt-e4b` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for Google login | See step 5 |
| `GOOGLE_REDIRECT_URI` | no | Defaults to `<origin>/api/auth/google/callback` |
| `XP_SEED` | no | `true` on the first deploy to load demo rooms, then `false` |
| `CRON_SECRET` | for reminders | Random secret; Vercel sends it to the reminder cron as a Bearer token |
| `RESEND_API_KEY` | no | Enables reminder emails (in-app reminders work without it) |
| `REMINDER_FROM_EMAIL` | no | Verified Resend sender, e.g. `X-Pace <reminders@yourdomain.com>` |

Production behavior:
- `AUTH_SECRET` is **required** — the app throws at request time if it is missing.
- Demo data is **not** seeded unless `XP_SEED=true`.

## 4. First deploy

1. Trigger a deployment.
2. Open the site and sign up. The schema is created on the first request.
3. (Optional) To show demo listings, set `XP_SEED=true`, redeploy/restart, then
   set it back to `false`. Seeded landlord accounts use the password
   `XpaceDemo123` (e.g. `ama.landlord@xpace.local`).

> Seeding only inserts when the `rooms` table is empty, and every insert uses
> `ON CONFLICT DO NOTHING`, so repeated deploys are safe.

## 5. Rent countdown and reminders

When a payment confirms a booking, the app records `tenancy_start_at` and
`tenancy_end_at` (`start + months`). `/bookings` shows a live countdown such as
“9 months 3 weeks 4 days left”, plus a progress bar.

Every three months of the tenancy, the tenant receives an in-app rent reminder
with the quarterly amount and the time left. The schedule is `start + 3 months`,
`+6`, `+9`, … up to (but not including) the end date.

- `vercel.json` registers a daily Vercel Cron at **08:00 UTC**:
  `GET /api/cron/rent-reminders`.
- Set `CRON_SECRET` in Vercel. Vercel automatically sends
  `Authorization: Bearer $CRON_SECRET`; the route rejects other callers.
- Reminders are idempotent: `rent_reminders` has a unique
  `(booking_id, period_index)` key, so reruns never duplicate messages.
- `/bookings` also sweeps the current tenant on page load, so local development
  shows reminders without waiting for the cron.
- To send email too, set `RESEND_API_KEY` and `REMINDER_FROM_EMAIL`. Without
  them, reminders stay in the in-app inbox.

Manual check (local development, no `CRON_SECRET` required):

```bash
curl http://localhost:3000/api/cron/rent-reminders
```

In production, pass the secret:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  https://<your-vercel-domain>/api/cron/rent-reminders
```

## 6. Landlord verification and posting

Landlord accounts must verify a Ghana Card before they can publish homes.

- `/landlord` — portfolio, verification status, posted homes.
- `/landlord/verify` — submit a Ghana Card number (`GHA-123456789-0`). The
  provider step is **simulated** in this build: a well-formed number and name
  are auto-approved. Replace the approval in
  `lib/server/verification/service.ts` with an NIA/KYC call when available.
- `/landlord/post` — listing form, only reachable once verified.

Verification state and the card number live on `users`
(`verification_state`, `ghana_card_number`, timestamps); a landlord code is
allocated on first verification. The bundled schema adds these columns (and an
`ALTER TABLE` for existing databases), so `npm run db:push` upgrades an existing
Neon database in place.

## 7. Google sign-in (optional)

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials),
   create an **OAuth client ID → Web application**.
2. Add authorized redirect URIs:
   - `http://localhost:3000/api/auth/google/callback`
   - `https://<your-vercel-domain>/api/auth/google/callback`
3. Copy the client ID/secret into Vercel env vars and redeploy.
4. Without credentials, production shows a "not configured" notice; it never
   fakes a login in production.

## 8. Local development

```bash
# .env.local
DATABASE_URL=postgresql://...   # Neon (or any Postgres)
AUTH_SECRET=...
NVIDIA_API_KEY=...
```

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 25 suites / 153 tests (PGlite, no network)
npm run typecheck
npm run build
```

Local development seeds demo data automatically (`NODE_ENV=development`). To
disable it, set `XP_SEED=false`.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `DATABASE_URL is not set` | Add the env var in Vercel and redeploy |
| `AUTH_SECRET must be set` | Add a 16+ char secret (use 32+ random bytes) |
| `relation "users" does not exist` | Schema was not applied — check `DATABASE_URL` and hit the site again, or run `npm run db:push` |
| Login loops / no session | `AUTH_SECRET` changed between deploys (invalidates old cookies) |
| AI returns 503 | `NVIDIA_API_KEY` missing; it is server-only and never sent to the browser |
| AI returns 502 | Key invalid, model retired, or NVIDIA unreachable |
| Google button says "not configured" | Set `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` |
| Reminder cron returns 401 | `CRON_SECRET` does not match Vercel's `Authorization` header |
| Reminder cron returns 503 | Set `CRON_SECRET` in the production environment |
| No reminders after 3 months | Booking must be `confirmed`/`active`; check `/api/cron/rent-reminders` |
