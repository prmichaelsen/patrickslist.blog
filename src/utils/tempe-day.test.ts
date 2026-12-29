/*
 * @scry.entry
 * id: code.patrickslist-tempe-day-test~7ca1cf96
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:patrickslist", "patrickslist"]
 * summary: >
 *   Tests tempeDayKey and pickRanked (AI search order). Also: patrickslist.
 * rationale: >
 *   Fix from the patrickslist.blog bugfinder audit of 2026-12-28.
 * applies: changing the day key or enhanced search order
 * seeded_questions:
 *   - "Is AI search ranking order tested?"
 *   - "patrickslist-tempe-day-test"
 * @scry.entry.end
 */
import { describe, expect, it } from 'vitest'
import { pickRanked } from '~/lib/search'
import { tempeDayKey } from './tempe-day'

describe('tempeDayKey', () => {
  it('is still Monday in Tempe when UTC has reached Tuesday', () => {
    expect(tempeDayKey(new Date('2026-12-29T02:00:00Z'))).toBe('mon')
    expect(tempeDayKey(new Date('2026-12-29T07:00:00Z'))).toBe('tue')
  })
})

describe('pickRanked', () => {
  it('keeps the ranked order and skips unknown or repeated slugs', () => {
    const recs = [{ slug: 'a' }, { slug: 'b' }, { slug: 'c' }]
    expect(pickRanked(recs, ['c', 'x', 'a', 'c']).map(r => r.slug)).toEqual(['c', 'a'])
  })
})
