-- Apply to a dedicated family D1 database, never to a clinic database.
-- Only approved slots own a snapshot. Revoke/replace clears that snapshot;
-- the monotonically increasing pair_epoch is retained as a tombstone.
CREATE TABLE IF NOT EXISTS pair_devices (
  id TEXT PRIMARY KEY,
  slot TEXT NOT NULL CHECK(slot IN ('ao','riku')),
  public_key TEXT NOT NULL,
  code_hash TEXT UNIQUE,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS device_expiry ON pair_devices(expires_at);
CREATE TABLE IF NOT EXISTS family_slots (
  slot TEXT PRIMARY KEY CHECK(slot IN ('ao','riku')),
  device_id TEXT UNIQUE REFERENCES pair_devices(id),
  pair_epoch INTEGER NOT NULL DEFAULT 0,
  reset_epoch INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0,
  snapshot TEXT,
  etag TEXT,
  received_at INTEGER,
  metric_day TEXT,
  observations INTEGER,
  boards INTEGER,
  active_day TEXT,
  CHECK (device_id IS NOT NULL OR snapshot IS NULL)
);
INSERT OR IGNORE INTO family_slots(slot) VALUES ('ao'), ('riku');

-- Signed requests have a five minute clock tolerance in either direction.
CREATE TABLE IF NOT EXISTS sync_nonce (
  device_id TEXT NOT NULL,
  nonce TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(device_id, nonce)
);
CREATE INDEX IF NOT EXISTS nonce_expiry ON sync_nonce(expires_at);
CREATE TABLE IF NOT EXISTS auth_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_expiry ON auth_state(expires_at);
CREATE TABLE IF NOT EXISTS daily_digest (
  day TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  owner TEXT NOT NULL,
  lease_until INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
