# X-Pace — Business Logic

Framework-agnostic domain logic lives in `lib/core/`. It is pure TypeScript with
no Next.js, no database and no third-party calls, so it can be unit-tested and
later wired to any persistence layer.

## Module map

| Module | Responsibility |
|---|---|
| `money.ts` | Integer minor units (pesewas), basis-point math, rounding, parsing/formatting |
| `pricing.ts` | Single source of truth for every amount in a transaction |
| `verification.ts` | Ghana Card normalisation/validation, masking, verification transitions |
| `listing.ts` | Listing form validation, categories, Ghana regions, stock-photo fallback |
| `landlord-code.ts` | `XPLD-YYYY-NNNNNN` codes: format, validate, collision-safe allocation |
| `state-machine.ts` | Tiny finite-state-machine engine (illegal transitions throw) |
| `workflows.ts` | Verification, room, booking, agreement and payment state machines |
| `rbac.ts` | Role → action permission matrix |
| `agreements.ts` | Agreement versions, approvals, e-signature evidence, tamper detection |
| `dates.ts` | Month arithmetic with month-end clamping, countdown breakdown formatting |
| `tenancy.ts` | Tenancy end date + every-three-months reminder schedule |
| `payments.ts` | Idempotent provider events, settlement ledger, receipt numbers/snapshots |
| `booking.ts` | Atomic room holds, accept/reject/cancel, expiry, full booking lifecycle |

## Core guarantees (each covered by tests)

- **Money conservation** — for every quote:
  `landlordPayout + platformRevenue === tenantPayableTotal`.
- **No double-deduction** — `platformRevenue = markup + tenantFee + landlordFee`,
  computed once.
- **Advance** — 50% of the tenant-facing rent total; balance is the remainder.
- **No double-booking** — a room can only be held by one booking at a time;
  `tryHold` is atomic (the in-memory store and the Postgres adapter's conditional
  `UPDATE ... WHERE state = 'available' RETURNING id` both guarantee this). Stale
  holds expire and free the room.
- **Idempotent payments** — replaying a provider event id is a no-op; events that
  move a payment backwards are rejected.
- **Agreements finalize only when both parties sign**, and any tampering with the
  content invalidates the hash and blocks signing.
- **Tenancy clock** — confirmation sets `tenancy_start_at`; the end is
  `start + months` with month-end clamping. The countdown reports calendar
  months/weeks/days, and reminders are scheduled every three months.
- **Reminder idempotency** — each `(booking, 3-month period)` is sent once, even
  if the cron sweeps repeatedly or two instances run concurrently.
- **Verified landlords only** — posting requires `role === "landlord"` and a
  verified Ghana Card. The verification flow follows
  `unverified → pending → verified`; the card number is normalised and masked.
- **Listing validation is pure** — title, description, category, region, rent,
  beds and baths are validated before any SQL runs; blank photos fall back to a
  categorised stock image.
- **RBAC** — every role has an explicit allow-list; unlisted actions are denied.

## Pricing model (defaults)

| Input | Value |
|---|---|
| Markup | 5% (500 bps) on the landlord's stated rent, tenant-facing |
| Tenant platform fee | GH₵50 flat |
| Landlord platform fee | GH₵50 flat |
| Advance | 50% of the tenant-facing rent total |

Example — GH₵1,000/month for 24 months:

| Item | Amount |
|---|---|
| Tenant monthly rent | GH₵1,050 |
| Rent total | GH₵25,200 |
| Tenant fee | GH₵50 |
| **Tenant pays** | **GH₵25,250** |
| Advance (50%) | GH₵12,600 |
| Balance | GH₵12,600 |
| Landlord payout | GH₵23,950 |
| Platform revenue | GH₵1,300 |

## Run the tests

```bash
npm test          # run once
npm run test:watch
npm run typecheck
npm run build
```

25 suites / 153 tests cover the domain modules above plus the Postgres adapters,
the end-to-end booking service, tenancy reminders, landlord verification/posting
and the X-Pace AI layer (see `BACKEND.md`, `AI.md`).

## HTTP surface

- `POST /api/quote` — computes a quote from the pricing engine.

  ```bash
  curl -X POST http://localhost:3000/api/quote \
    -H 'content-type: application/json' \
    -d '{"baseMonthlyRentMinor":100000,"months":24}'
  ```

  Returns the full itemized quote, or `400` with a message for invalid input.

- Server actions in `lib/server/bookings/actions.ts`:
  `requestBookingAction`, `acceptBookingAction`, `rejectBookingAction`,
  `cancelBookingAction`, `payBookingAction` — used by `/homes/[id]` and
  `/bookings` (see `BACKEND.md`).
- Server actions in `lib/server/landlord/actions.ts`:
  `verifyGhanaCardAction`, `createListingAction` — used by `/landlord/verify`
  and `/landlord/post`.

## Not built yet (next)

- Real Ghana Card (NIA/KYC) provider adapter — the machine, storage and UI are
  ready; only the simulated approval needs replacing.
- Payment/escrow partner adapter (the current payment step is simulated) and the
  notifications queue (email/SMS).
