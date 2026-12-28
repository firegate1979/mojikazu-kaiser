CREATE TABLE IF NOT EXISTS cog_parent_settings (
  slot TEXT PRIMARY KEY CHECK(slot IN ('ao','riku','kake','io')),
  birth_ym TEXT CHECK(birth_ym IS NULL OR (length(birth_ym) = 7 AND substr(birth_ym, 5, 1) = '-')),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS cog_snapshots (
  slot TEXT NOT NULL CHECK(slot IN ('ao','riku','kake','io')),
  period TEXT NOT NULL,
  reset_epoch INTEGER NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('passive','combined')),
  summary_json TEXT NOT NULL,
  computed_at INTEGER NOT NULL,
  PRIMARY KEY(slot, period)
);
