-- Additive only. Apply after the existing schema.sql, before enabling KAKE_PWA_ORIGIN.
-- No twin schema edits, reads, backfills or updates. Keep parent grants shared, not device grants.
CREATE TABLE IF NOT EXISTS kake_devices (
  id TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  code_hash TEXT UNIQUE,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS kake_device_expiry ON kake_devices(expires_at);
CREATE TABLE IF NOT EXISTS kake_slot (
  slot TEXT PRIMARY KEY CHECK(slot='kake'),
  device_id TEXT UNIQUE REFERENCES kake_devices(id),
  pair_epoch INTEGER NOT NULL DEFAULT 0,
  reset_epoch INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0,
  snapshot TEXT, etag TEXT, received_at INTEGER,
  metric_day TEXT, observations INTEGER, active_day TEXT,
  cmd_epoch INTEGER NOT NULL DEFAULT 0, cmd_id TEXT, cmd_dan INTEGER CHECK(cmd_dan BETWEEN 1 AND 19),
  cmd_state TEXT CHECK(cmd_state IN ('pending','leased','acked')),
  cmd_expires INTEGER, cmd_lease TEXT, cmd_lease_until INTEGER,
  CHECK (device_id IS NOT NULL OR (snapshot IS NULL AND cmd_id IS NULL)),
  CHECK (cmd_id IS NULL OR (cmd_state IS NOT NULL AND cmd_expires IS NOT NULL AND cmd_dan IS NOT NULL))
);
INSERT OR IGNORE INTO kake_slot(slot) VALUES ('kake');
CREATE TABLE IF NOT EXISTS kake_nonces (
  device_id TEXT NOT NULL, nonce TEXT NOT NULL, expires_at INTEGER NOT NULL,
  PRIMARY KEY(device_id,nonce)
);
CREATE INDEX IF NOT EXISTS kake_nonce_expiry ON kake_nonces(expires_at);
