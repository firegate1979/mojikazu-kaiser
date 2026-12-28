CREATE TABLE IF NOT EXISTS cog_probes (
  slot TEXT NOT NULL CHECK(slot IN ('ao','riku','kake','io')),
  session_id TEXT NOT NULL,
  reset_epoch INTEGER NOT NULL,
  day TEXT NOT NULL,
  form TEXT NOT NULL CHECK(form IN ('A','B','C')),
  motor_ms INTEGER CHECK(motor_ms IS NULL OR motor_ms BETWEEN 150 AND 5000),
  items_json TEXT NOT NULL,
  device_id TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY(slot,session_id)
);

CREATE TABLE IF NOT EXISTS cog_device_telemetry (
  slot TEXT NOT NULL CHECK(slot IN ('ao','riku','kake','io')),
  device_id TEXT NOT NULL,
  reset_epoch INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(slot,device_id)
);
