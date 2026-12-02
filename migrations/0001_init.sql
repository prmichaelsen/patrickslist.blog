-- Migration 0001: initial schema
-- This matches the existing live schema on patrickslist-db.
-- DO NOT apply remotely — the schema already exists in production.

CREATE TABLE IF NOT EXISTS recommendations (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  slug            TEXT NOT NULL UNIQUE,
  category        TEXT NOT NULL CHECK (category IN ('food','drink','coffee','shopping','services','entertainment','outdoors','other')),
  body_md         TEXT NOT NULL,
  excerpt         TEXT,
  address         TEXT,
  lat             REAL,
  lng             REAL,
  external_url    TEXT,
  hours_json      TEXT,
  photo_url       TEXT,
  status          TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  published_at    INTEGER,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recommendations_status ON recommendations (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_recommendations_category ON recommendations (category, status);
CREATE INDEX IF NOT EXISTS idx_recommendations_slug ON recommendations (slug);

CREATE TABLE IF NOT EXISTS recommendation_tags (
  recommendation_id TEXT NOT NULL REFERENCES recommendations(id) ON DELETE CASCADE,
  tag               TEXT NOT NULL,
  PRIMARY KEY (recommendation_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_recommendation_tags_tag ON recommendation_tags (tag);
