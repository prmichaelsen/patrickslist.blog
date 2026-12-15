-- Migration 0009: Fix seconds-based timestamps in recommendations table
-- Applied 2026-12-15
--
-- Root cause: some rows from early data import stored created_at/updated_at
-- as Unix seconds rather than milliseconds (Date.now() convention).
-- After the sitemap code fix (2026-12-13, removed *1000 from new Date()),
-- these rows display as 1970 dates in the sitemap and UI.
--
-- Fix: multiply any timestamp < 2_000_000_000 by 1000.
-- 2_000_000_000 seconds ≈ year 2033; a valid ms timestamp for a 2024-2026
-- record is ~1.7 trillion — far above this threshold, so the WHERE clause
-- is safe and idempotent.

UPDATE recommendations
  SET updated_at = updated_at * 1000
  WHERE updated_at < 2000000000;

UPDATE recommendations
  SET created_at = created_at * 1000
  WHERE created_at < 2000000000;

UPDATE recommendations
  SET published_at = published_at * 1000
  WHERE published_at IS NOT NULL AND published_at < 2000000000;
