-- v2 cloud save, multi-device login, io slot and "played days only" report.
-- Additive only. Apply after schema.sql and 0002_kakemon.sql.
-- No ALTER / UPDATE / DELETE / DROP. Existing tables (family_slots, pair_devices,
-- kake_slot, kake_devices, sync_nonce, kake_nonces, auth_state, daily_digest)
-- and their rows are neither read nor modified by this file.

-- Devices: up to 16 per app, each with its own non-extractable P-256 key.
-- Registering one never replaces another or clears any cloud data.
CREATE TABLE IF NOT EXISTS sync_devices (
  id TEXT PRIMARY KEY,
  app TEXT NOT NULL CHECK(app IN ('kaiser','kake','io')),
  public_key TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'other' CHECK(label IN ('ipad','iphone','android','mac','windows','other')),
  origin_v1 TEXT CHECK(origin_v1 IS NULL OR origin_v1 IN ('ao','riku','kake')),
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS sync_nonce_v2 (
  device_id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(device_id, nonce)
);

-- Device login requests. A parent approves them in the existing WOFF
-- (/parent/, the already registered LINE WORKS endpoint), either from the
-- pending list or by the 8-character code. Only code hashes are stored.
CREATE TABLE IF NOT EXISTS device_login (
  id TEXT PRIMARY KEY,
  app TEXT NOT NULL CHECK(app IN ('kaiser','kake','io')),
  public_key TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'other',
  code_hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL CHECK(state IN ('pending','approved','denied')),
  device_id TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- One merged save document per child slot.
CREATE TABLE IF NOT EXISTS save_slots (
  slot TEXT PRIMARY KEY CHECK(slot IN ('ao','riku','kake','io')),
  app TEXT NOT NULL CHECK(app IN ('kaiser','kake','io')),
  reset_epoch INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0,
  schema_v INTEGER NOT NULL DEFAULT 1,
  manifest TEXT NOT NULL DEFAULT '{}',
  applied TEXT NOT NULL DEFAULT '{}',
  commit_id TEXT,
  updated_at INTEGER,
  updated_by TEXT
);
INSERT OR IGNORE INTO save_slots(slot, app) VALUES
  ('ao','kaiser'), ('riku','kaiser'), ('kake','kake'), ('io','io');
CREATE TABLE IF NOT EXISTS save_parts (
  slot TEXT NOT NULL,
  part TEXT NOT NULL CHECK(part IN ('core','learn')),
  doc TEXT NOT NULL,
  etag TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  PRIMARY KEY(slot, part)
);
CREATE TABLE IF NOT EXISTS save_history (
  slot TEXT NOT NULL,
  reset_epoch INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  part TEXT NOT NULL,
  doc TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('push','pre-reset','pre-restore')),
  PRIMARY KEY(slot, reset_epoch, revision, part)
);

-- Parent dashboard projection derived from the merged save (all four slots).
CREATE TABLE IF NOT EXISTS slot_views (
  slot TEXT PRIMARY KEY CHECK(slot IN ('ao','riku','kake','io')),
  reset_epoch INTEGER NOT NULL DEFAULT 0,
  save_revision INTEGER NOT NULL DEFAULT 0,
  snapshot TEXT,
  etag TEXT,
  received_at INTEGER
);

-- Daily activity cards (numbers and fixed IDs only) and the notification
-- watermark. Cards are computed from the merged save, so one row per slot/day.
CREATE TABLE IF NOT EXISTS activity_days (
  slot TEXT NOT NULL CHECK(slot IN ('ao','riku','kake','io')),
  day TEXT NOT NULL,
  device_id TEXT NOT NULL DEFAULT 'merged',
  reset_epoch INTEGER NOT NULL,
  events INTEGER NOT NULL,
  notified_events INTEGER NOT NULL DEFAULT 0,
  card TEXT NOT NULL,
  notified_card TEXT,
  first_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(slot, day, device_id)
);
CREATE TABLE IF NOT EXISTS digest_items (
  digest_day TEXT NOT NULL,
  slot TEXT NOT NULL,
  card_day TEXT NOT NULL,
  device_id TEXT NOT NULL,
  events_upto INTEGER NOT NULL,
  PRIMARY KEY(digest_day, slot, card_day, device_id)
);
