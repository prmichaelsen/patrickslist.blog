/*
 * @scry.entry
 * id: code.patrickslist-tempe-day~36e6a41a
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:patrickslist", "patrickslist"]
 * summary: >
 *   tempeDayKey gives the weekday in America/Phoenix for server and browser alike. Also: patrickslist, wrong day bold, UTC, timezone.
 * rationale: >
 *   Fix from the patrickslist.blog bugfinder audit of 2026-12-28.
 * applies: computing today on patrickslist.blog
 * seeded_questions:
 *   - "Which timezone decides today on patrickslist?"
 *   - "patrickslist-tempe-day"
 * @scry.entry.end
 */
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/Phoenix' })

/**
 * The opening-hours key ('mon' … 'sun') for this moment in Tempe. The server
 * runs in UTC and visitors anywhere, so neither one's own day is used.
 */
export function tempeDayKey(now: Date): string {
  return WEEKDAY.format(now).toLowerCase()
}
