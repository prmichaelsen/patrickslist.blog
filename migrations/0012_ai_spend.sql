-- AI gateway spend counters: one row per calendar month ("month:2026-12") and
-- one per anonymous chat session ("session:<id>"). Held in D1 because an
-- upsert adds atomically; the earlier KV counters were read-then-write and
-- lost increments when calls overlapped.
CREATE TABLE IF NOT EXISTS ai_spend (
  key        TEXT PRIMARY KEY,
  usd        REAL NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
