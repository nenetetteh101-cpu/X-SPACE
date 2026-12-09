# X-Pace — Business Logic

Framework-agnostic domain logic lives in `lib/core/`. It is pure TypeScript with
no Next.js, no database and no third-party calls, so it can be unit-tested and
later wired to any persistence layer.

## Module map

| Module | Responsibility |
|---|---|
| `money.ts` | Integer minor units (pesewas), basis-point math, rounding, formatting |
| `pricing.ts` | Single source of truth for every amount in a transaction |
| `landlord-code.ts` | `XPLD-YYYY-NNNNNN` codes: format, validate, collision-safe allocation |
| `state-machine.ts` | Tiny finite-state-machine engine (illegal transitions throw) |
| `workflows.ts` | Verification, room, booking, agreement and payment state machines |
| `rbac.ts` | Role → action permission matrix |
| `agreements.ts` | Agreement versions, approvals, e-signature evidence, tamper detection |
| `dates.ts` | Month arithmetic with month-end clamping (move-in → expiry) |
| `payments.ts` | Idempotent provider events, settlement ledger, receipt numbers/snapshots |
| `booking.ts` | Atomic room holds, accept/reject/cancel, expiry, full booking lifecycle |

## Core guarantees (each covered by tests)

- **Money conservation** — for every quote:
  `landlordPayout + platformRevenue === tenantPayableTotal`.
- **No double-deduction** — `platformRevenue = markup + tenantFee + landlordFee`,
  computed once.
- **Advance** — 50% of the tenant-facing rent total; balance is the remainder.
- **No double-booking** — a room can only be held by one booking at a time;
  `tryHold` is atomic (the in-memory store and the SQLite adapter's conditional
  `UPDATE ... WHERE state = 'available'` both guarantee this). Stale holds expire
  and free the room.
- **Idempotent payments** — replaying a provider event id is a no-op; events that
  move a payment backwards are rejected.
- **Agreements finalize only when both parties sign**, and any tampering with the
  content invalidates the hash and blocks signing.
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

20 suites / 129 tests cover the domain modules above plus the SQLite adapters,
the end-to-end booking service and the X-Pace AI layer (see `BACKEND.md`, `AI.md`).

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

## Not built yet (next)

- Postgres/Prisma adapters for a multi-instance deployment. The repository
  interfaces are in place (`UserStore`, `BookingStore`); the SQLite adapters can
  be swapped without touching domain code.
- Ghana Card verification provider adapter (verification machine is ready).
- Payment/escrow partner adapter (the current payment step is simulated) and the
  notifications queue (email/SMS).
