/**
 * Postgres schema (Neon), inlined so the server bundle never reads files at
 * runtime. `db/schema.sql` mirrors this exactly for CLI use; a test enforces
 * parity. Applied idempotently on first database access (see client.ts).
 */
export const SCHEMA_SQL = `
-- X-Pace relational schema (Postgres / Neon).
-- Applied idempotently on first database access (see lib/server/db/client.ts).
-- Money is stored as integer minor units (pesewas). Timestamps are ISO 8601.

CREATE TABLE IF NOT EXISTS users (
  id                        TEXT PRIMARY KEY,
  email                     TEXT NOT NULL,
  name                      TEXT NOT NULL,
  role                      TEXT NOT NULL DEFAULT 'tenant',
  password_hash             TEXT,
  google_sub                TEXT UNIQUE,
  landlord_code             TEXT UNIQUE,
  ghana_card_number         TEXT,
  verification_state        TEXT NOT NULL DEFAULT 'unverified',
  verification_submitted_at TEXT,
  verification_verified_at  TEXT,
  created_at                TEXT NOT NULL
);

-- Older databases were created before Ghana Card verification existed.
ALTER TABLE users ADD COLUMN IF NOT EXISTS ghana_card_number TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_state TEXT NOT NULL DEFAULT 'unverified';
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_submitted_at TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_verified_at TEXT;

CREATE TABLE IF NOT EXISTS rooms (
  id                  TEXT PRIMARY KEY,
  landlord_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title               TEXT NOT NULL,
  description         TEXT NOT NULL DEFAULT '',
  category            TEXT NOT NULL,
  location            TEXT NOT NULL,
  region              TEXT NOT NULL DEFAULT '',
  image_url           TEXT NOT NULL,
  image_alt           TEXT NOT NULL DEFAULT '',
  monthly_rent_minor  INTEGER NOT NULL,
  beds                INTEGER NOT NULL DEFAULT 1,
  baths               INTEGER NOT NULL DEFAULT 1,
  state               TEXT NOT NULL DEFAULT 'available',
  held_by_booking_id  TEXT,
  hold_expires_at     TEXT,
  created_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookings (
  id               TEXT PRIMARY KEY,
  room_id          TEXT NOT NULL REFERENCES rooms(id),
  tenant_id        TEXT NOT NULL REFERENCES users(id),
  landlord_id      TEXT NOT NULL REFERENCES users(id),
  months           INTEGER NOT NULL,
  state            TEXT NOT NULL,
  requested_at     TEXT NOT NULL,
  hold_expires_at  TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  tenancy_start_at TEXT,
  tenancy_end_at   TEXT
);

-- Older databases were created before the tenancy clock existed.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS tenancy_start_at TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS tenancy_end_at TEXT;

CREATE TABLE IF NOT EXISTS payments (
  id           TEXT PRIMARY KEY,
  booking_id   TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  method       TEXT NOT NULL,
  state        TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_events (
  event_id    TEXT PRIMARY KEY,
  payment_id  TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS agreements (
  id           TEXT PRIMARY KEY,
  booking_id   TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  state        TEXT NOT NULL,
  content      TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  signatures   TEXT NOT NULL DEFAULT '[]',
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  booking_id TEXT REFERENCES bookings(id) ON DELETE CASCADE,
  read_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rent_reminders (
  id           TEXT PRIMARY KEY,
  booking_id   TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  period_index INTEGER NOT NULL,
  due_at       TEXT NOT NULL,
  sent_at      TEXT NOT NULL,
  UNIQUE (booking_id, period_index)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));
CREATE INDEX IF NOT EXISTS idx_rooms_state     ON rooms(state);
CREATE INDEX IF NOT EXISTS idx_rooms_landlord  ON rooms(landlord_id);
CREATE INDEX IF NOT EXISTS idx_bookings_room   ON bookings(room_id);
CREATE INDEX IF NOT EXISTS idx_bookings_tenant ON bookings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_bookings_landlord ON bookings(landlord_id);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_rent_reminders_booking ON rent_reminders(booking_id);
`.trim();
