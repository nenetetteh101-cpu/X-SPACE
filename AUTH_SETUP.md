# Authentication setup

X-Pace auth is fully wired: accounts, hashed passwords, signed-cookie sessions,
protected routes, logout, and Google sign-in. This page covers how it works and
what to configure.

## What works out of the box

- **Email + password signup and login** — no configuration needed.
  - Signup lets the user choose **Tenant** or **Landlord**.
  - Accounts persist to the SQLite `users` table (`.data/xpace.db`, gitignored).
  - Sessions are signed HttpOnly cookies (`xp_session`, 7-day expiry).
- **Google sign-in**
  - **With credentials** (`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`): real
    Google OAuth — the verified profile creates/links an account and logs in.
  - **Without credentials, in development**: a local demo account
    (`Google Demo`) is signed in so the button works end to end.
  - **Without credentials, in production**: the button returns a clear "not
    configured" notice. Never fakes a login in production.

A generated `AUTH_SECRET` is already in `.env.local` for this workspace.

## Enable real Google OAuth

1. Go to the [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
   and create (or pick) a project.
2. Configure the **OAuth consent screen** (External is fine for testing).
3. **Create credentials → OAuth client ID → Web application.**
4. Add **Authorized redirect URIs**:
   - `http://localhost:3000/api/auth/google/callback`
   - `https://<your-production-domain>/api/auth/google/callback`
5. Copy the client ID and secret into `.env.local` (or your host's env):

   ```bash
   GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=xxxxxxxxxxxxxxxx
   # Optional; defaults to <origin>/api/auth/google/callback
   # GOOGLE_REDIRECT_URI=
   ```

6. Restart the dev server (`npm run dev`).

> The `state` parameter is validated with an HttpOnly cookie to prevent CSRF.
> The callback exchanges the code server-side; the client secret never reaches
> the browser.

## Production checklist

- **`AUTH_SECRET`** — set to 32+ random bytes (16-char minimum enforced).
  Generate with:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- **Storage** — accounts live in SQLite (`SqliteUserStore`) via
  `lib/server/db/client.ts`. This is a solid single-instance backend; for
  multiple app instances or managed Postgres, implement a Prisma-backed
  `UserStore` (`lib/core/auth/user-store.ts` is the interface) and swap it in
  `lib/server/auth/instance.ts`. Existing `.data/users.json` accounts are
  imported automatically the first time the SQLite users table is empty.
- **Google credentials** — required if you want the Google button in production.
- **HTTPS** — the session cookie is automatically marked `Secure` in production.

## Where things live

| Concern | Path |
| --- | --- |
| Domain logic (hashing, sessions, accounts) | `lib/core/auth/` |
| SQLite database client + user adapter | `lib/server/db/client.ts`, `lib/server/db/sqlite-user-store.ts` |
| Session/cookie helpers + current user | `lib/server/auth/context.ts` |
| Server actions (login/signup/logout) | `lib/server/auth/actions.ts` |
| Google OAuth start / callback | `app/api/auth/google/route.ts`, `.../callback/route.ts` |
| Auth UI | `components/auth/` |
| Tests | `lib/core/auth/__tests__/`, `lib/server/auth/__tests__/` |

## Roles

Signup offers **Tenant** and **Landlord**. The RBAC domain also defines
`inspector` and `admin`; those are assigned by an administrator (no self-signup).
