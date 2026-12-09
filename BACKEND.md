# X-Pace backend

The backend is a **SQLite database** accessed through small repository adapters,
with the business rules kept in framework-free `lib/core/` modules. Auth,
sessions, room listings, bookings, payments and agreements are all wired to real
storage and exposed through Server Actions / Route Handlers.

## Architecture

```
lib/core/*                  pure domain logic (no Next.js, no DB) — 88 tests
lib/server/db/*             SQLite adapters + schema + seed
lib/server/auth/*           sessions, current user, login/signup actions
lib/server/bookings/*       booking/payment orchestration + server actions
lib/server/ai/*             X-Pace AI (NVIDIA): config, prompt, streaming, rate limit
app/*                       UI pages and API routes
```

The domain only talks to interfaces (`UserStore`, `BookingStore`), so the SQLite
layer can be replaced (e.g. Postgres/Prisma) without changing business rules.

## Data model

Schema lives in `db/schema.sql` (mirrored by `lib/server/db/schema.ts`; a test
fails if they drift).

| Table | Purpose |
|---|---|
| `users` | Accounts: email, name, role, password hash, Google sub, landlord code |
| `rooms` | Listings: landlord, title, location, image, rent (pesewas), state, current hold |
| `bookings` | Tenancy requests + lifecycle state, hold expiry, parties |
| `payments` | One row per payment attempt (method, state, amount) |
| `payment_events` | Provider events by unique id — used for idempotency |
| `agreements` | Versioned content hash + e-signature records per booking |

Money is always integer **minor units (pesewas)**. Timestamps are ISO 8601.
Foreign keys are enforced and the database runs in WAL mode.

## Where data lives

| Variable | Default | Meaning |
|---|---|---|
| `XP_DATA_DIR` | `./.data` | Directory holding the database |
| `XP_DB_PATH` | `<XP_DATA_DIR>/xpace.db` | Full database path |
| `XP_SEED` | dev-only | `true` forces seeding, `false` disables it |

```bash
npm run db:reset   # delete the local database; recreated + reseeded on next request
```

In development the database seeds **8 demo rooms** and **8 landlord accounts** on
first use. Seeded landlords (e.g. `ama.landlord@xpace.local`) share the demo
password **`XpaceDemo123`**. Seeding is skipped in tests and production unless
`XP_SEED=true`.

Accounts from the old JSON store (`.data/users.json`) are imported automatically
the first time the SQLite `users` table is empty, so existing logins keep working.

## Booking + payment flow

`lib/server/bookings/service.ts` orchestrates the domain machines against SQLite:

```
tenant requests   requested      room: available -> on_request (15-min hold)
landlord accepts  agreement_pending   room: on_request -> reserved
                  + agreement created (landlord signature)
tenant pays       signed -> payment_pending -> confirmed
                  room: reserved -> booked
                  agreement: both signed -> finalized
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

## Server actions

| Action | Who | Effect |
|---|---|---|
| `requestBookingAction` | tenant | Holds a room, creates a booking |
| `acceptBookingAction` | landlord | Reserves the room, prepares the agreement |
| `rejectBookingAction` | landlord | Releases the room |
| `cancelBookingAction` | tenant/landlord | Releases the room |
| `payBookingAction` | tenant | Simulated payment → confirmed tenancy |

Used by:

- `/homes/[id]` — room detail, price breakdown, tenancy length + request form.
- `/bookings` — the signed-in user's bookings, with role-aware Accept/Reject/
  Cancel/Pay controls and status.

`POST /api/quote` remains available for quoting without a session.

### X-Pace AI

`POST /api/ai/chat` streams an assistant reply from NVIDIA's OpenAI-compatible
API. It requires a session, is rate-limited per user, and grounds each prompt in
the live `rooms` table plus the user's bookings. Configure `NVIDIA_API_KEY` to
enable it; see `AI.md` for models, settings and safety notes.

## Tests

```bash
npm test            # 20 suites / 129 tests
npm run typecheck
npm run build
```

Coverage includes: SQLite user/booking stores, schema parity, the full
request → accept → pay → confirm flow, double-booking protection, room release on
cancel/reject, and RBAC rejections, plus AI input validation, prompt grounding,
SSE parsing, inventory search (area/budget/bedrooms/category/amenities) and rate
limiting, and all pure domain suites.

## Moving to Postgres/Prisma

1. Add a Prisma schema mirroring `db/schema.sql` (same columns/constraints).
2. Implement `UserStore` (`lib/core/auth/user-store.ts`) and `BookingStore`
   (`lib/core/booking.ts`) with Prisma. Keep `tryHold` a single conditional
   `UPDATE ... WHERE state = 'available'` (or a transaction with a row lock).
3. Swap the adapters in `lib/server/auth/instance.ts` and
   `lib/server/bookings/service.ts`.
4. Re-point the read queries in `lib/server/db/rooms.ts` and
   `lib/server/db/bookings-repo.ts`.

Nothing in `lib/core/` changes.
