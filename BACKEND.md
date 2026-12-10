# X-Pace backend

The backend is a **Postgres database (Neon)** accessed through small repository
adapters, with the business rules kept in framework-free `lib/core/` modules.
Auth, sessions, room listings, bookings, payments and agreements are all wired to
real storage and exposed through Server Actions / Route Handlers.

## Architecture

```
lib/core/*                  pure domain logic (no Next.js, no DB) — 88 tests
lib/server/db/*             Postgres adapters + schema + seed
lib/server/auth/*           sessions, current user, login/signup actions
lib/server/bookings/*       booking/payment orchestration + server actions
lib/server/ai/*             X-Pace AI (NVIDIA): config, prompt, streaming, rate limit
app/*                       UI pages and API routes
```

The domain only talks to interfaces (`UserStore`, `BookingStore`), so the
storage layer can be replaced without changing business rules. Production uses
Neon over HTTP (`@neondatabase/serverless`); tests run the same SQL on PGlite.

## Data model

Schema lives in `db/schema.sql` (mirrored by `lib/server/db/schema.ts`; a test
fails if they drift).

| Table | Purpose |
|---|---|
| `users` | Accounts: email, name, role, password hash, Google sub, landlord code, Ghana Card + verification state |
| `rooms` | Listings: landlord, title, location, image, rent (pesewas), state, current hold |
| `bookings` | Tenancy requests + lifecycle state, hold expiry, parties, tenancy start/end |
| `payments` | One row per payment attempt (method, state, amount) |
| `payment_events` | Provider events by unique id — used for idempotency |
| `agreements` | Versioned content hash + e-signature records per booking |
| `notifications` | Tenant inbox; rent reminders are written here |
| `rent_reminders` | Sent schedule per booking, unique `(booking_id, period_index)` |

Money is always integer **minor units (pesewas)**. Timestamps are ISO 8601.
Foreign keys are enforced; uniqueness on email is case-insensitive via a
`lower(email)` unique index.

## Where data lives

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | — (required) | Neon Postgres connection string |
| `XP_SEED` | dev-only | `true` forces seeding, `false` disables it |

The app applies `db/schema.sql` idempotently on first database access, so a
fresh Neon database is ready on the first request. To apply it manually:

```bash
npm run db:push   # applies db/schema.sql to DATABASE_URL
```

In development the database seeds **8 demo rooms** and **8 landlord accounts** on
first use. Seeded landlords (e.g. `ama.landlord@xpace.local`) share the demo
password **`XpaceDemo123`**. Seeding is skipped in tests and production unless
`XP_SEED=true`.

## Booking + payment flow

`lib/server/bookings/service.ts` orchestrates the domain machines against Postgres:

```
tenant requests   requested      room: available -> on_request (15-min hold)
landlord accepts  agreement_pending   room: on_request -> reserved
                  + agreement created (landlord signature)
tenant pays       signed -> payment_pending -> confirmed
                  room: reserved -> booked
                  agreement: both signed -> finalized
                  tenancy_start_at = payment time
                  tenancy_end_at   = start + months
landlord rejects  rejected       room: -> available
either cancels    cancelled      room: -> available
```

- Double-booking is prevented by one atomic statement:
  `UPDATE rooms SET state='on_request' ... WHERE id=? AND state='available'`.
- RBAC is enforced on every action (`tenant` can request/pay, `landlord` can
  accept/reject), then the domain re-checks ownership (e.g. only the real
  landlord can accept).
- **Payments are simulated.** `payBookingAction` runs the real payment state
  machine (`initiated → pending → succeeded → held`), writes `payments` /
  `payment_events`, and confirms the booking. **No real money moves.** A real
  provider adapter (Paystack/Flutterwave/MoMo) should emit these events via a
  webhook instead — the idempotency logic in `lib/core/payments.ts` is ready.

## Rent countdown + reminders

- `lib/core/dates.ts` breaks the remaining time into calendar months, weeks,
  days, hours, minutes and seconds (`timeRemaining`, `formatTimeRemaining`).
- `lib/core/tenancy.ts` derives the tenancy end and the reminder schedule:
  `start + 3 months`, `+6`, `+9`, excluding the end date.
- `/bookings` renders a live client countdown and progress bar for every
  booking with tenancy dates.
- `lib/server/notifications/rent-reminders.ts` sweeps due reminders and writes
  them to `notifications` for the tenant. The reminder + notification insert is
  one CTE, so concurrent sweeps cannot duplicate a message.
- `GET /api/cron/rent-reminders` is the daily Vercel Cron target (08:00 UTC,
  configured in `vercel.json`) and requires `CRON_SECRET`. `/bookings` also
  sweeps the current tenant so local development works without cron.
- Optional email delivery uses Resend when `RESEND_API_KEY` and
  `REMINDER_FROM_EMAIL` are set; in-app delivery always works.

## Landlord verification + posting

Only verified landlords can publish homes.

- `lib/core/verification.ts` normalises and validates Ghana Card numbers
  (`GHA-XXXXXXXXX-X`), masks them for display, and drives the existing
  `verificationMachine` (`unverified → pending → verified`).
- `lib/server/verification/service.ts` runs the check. The provider call is
  **simulated**: a well-formed card number and matching printed name are
  auto-approved. Swap the auto-approval for an NIA/KYC result without touching
  the persistence or UI.
- Verification is stored on `users` (`ghana_card_number`,
  `verification_state`, timestamps). A landlord code (`XPLD-YYYY-NNNNNN`) is
  allocated on first verification.
- `lib/server/listings/service.ts` gates on `role === "landlord"` **and**
  `verification_state === "verified"`, validates the form in
  `lib/core/listing.ts`, then inserts an `available` room.
- Pages: `/landlord` (hub + portfolio), `/landlord/verify` (Ghana Card form),
  `/landlord/post` (listing form). Direct visits to `/landlord/post` while
  unverified redirect to the verification page.

## Server actions

| Action | Who | Effect |
|---|---|---|
| `requestBookingAction` | tenant | Holds a room, creates a booking |
| `acceptBookingAction` | landlord | Reserves the room, prepares the agreement |
| `rejectBookingAction` | landlord | Releases the room |
| `cancelBookingAction` | tenant/landlord | Releases the room |
| `payBookingAction` | tenant | Simulated payment → confirmed tenancy |
| `markNotificationsReadAction` | signed-in | Marks rent reminders as read |
| `verifyGhanaCardAction` | landlord | Validates + records Ghana Card verification |
| `createListingAction` | verified landlord | Publishes a new `available` room |

Used by:

- `/homes/[id]` — room detail, price breakdown, tenancy length + request form.
- `/bookings` — the signed-in user's bookings, with role-aware Accept/Reject/
  Cancel/Pay controls and status.
- `/landlord` — landlord hub: verification status, portfolio and posted homes.
- `/landlord/verify` — Ghana Card verification form.
- `/landlord/post` — gated listing form for verified landlords.

`POST /api/quote` remains available for quoting without a session.

### X-Pace AI

`POST /api/ai/chat` streams an assistant reply from NVIDIA's OpenAI-compatible
API. It requires a session, is rate-limited per user, and grounds each prompt in
the live `rooms` table plus the user's bookings. Configure `NVIDIA_API_KEY` to
enable it; see `AI.md` for models, settings and safety notes.

## Tests

```bash
npm test            # 25 suites / 153 tests
npm run typecheck
npm run build
```

Coverage includes: Postgres user/booking stores (PGlite), schema parity, the full
request → accept → pay → confirm flow, double-booking protection, room release on
cancel/reject, tenancy countdown math and the 3/6/9-month reminder schedule,
reminder idempotency/backfill, Ghana Card validation + the landlord
verification/posting gates, RBAC rejections, plus AI input validation, prompt
grounding, SSE parsing, inventory search (area/budget/bedrooms/category/amenities)
and rate limiting, and all pure domain suites.

## Deployment

The app targets Vercel + Neon. See `DEPLOY.md` for creating the database, setting
`DATABASE_URL`/`AUTH_SECRET`, first-boot seeding and Google OAuth redirects.

## Extending storage

The repository functions in `lib/server/db/rooms.ts` and
`lib/server/db/bookings-repo.ts`, plus the `UserStore`/`BookingStore` adapters,
are the only code that knows SQL. To add a table, update `db/schema.sql` and
`lib/server/db/schema.ts` together (a test enforces parity). Keep the
double-booking guard a single conditional `UPDATE ... WHERE state = 'available'
RETURNING id` so it stays atomic across serverless instances.
