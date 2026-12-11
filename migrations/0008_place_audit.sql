-- Migration 0008: append-only place_audit table
-- Applied 2026-12-11
-- Records every change to a recommendation made by the weekly place checker.
-- Never delete from this table. written_by identifies the agent track or tool.

CREATE TABLE IF NOT EXISTS place_audit (
  id           TEXT PRIMARY KEY,         -- ULID
  place        TEXT NOT NULL,            -- slug of the recommendation
  field        TEXT NOT NULL,            -- column changed: 'external_url' | 'hours_json' | 'status' | 'closure_flag'
  old          TEXT,                     -- previous value (NULL if field was unset)
  new          TEXT,                     -- new value (NULL for closure_flag rows, which never change data)
  source_url   TEXT,                     -- primary source page consulted
  source_excerpt TEXT,                   -- quoted text from source that supports the change
  fetched_at   INTEGER NOT NULL,         -- epoch ms when source was fetched
  written_by   TEXT NOT NULL DEFAULT 'places-check', -- agent/script that wrote the row
  created_at   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_place_audit_place ON place_audit (place, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_place_audit_field ON place_audit (field);
