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

## 5. Google sign-in (optional)

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials),
   create an **OAuth client ID → Web application**.
2. Add authorized redirect URIs:
   - `http://localhost:3000/api/auth/google/callback`
   - `https://<your-vercel-domain>/api/auth/google/callback`
3. Copy the client ID/secret into Vercel env vars and redeploy.
4. Without credentials, production shows a "not configured" notice; it never
   fakes a login in production.

## 6. Local development

```bash
# .env.local
DATABASE_URL=postgresql://...   # Neon (or any Postgres)
AUTH_SECRET=...
NVIDIA_API_KEY=...
```

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 20 suites / 129 tests (PGlite, no network)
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
