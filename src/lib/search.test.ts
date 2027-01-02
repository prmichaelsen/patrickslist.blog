/* @scry.entry
id: code.patrickslist-match-count-test~d84ecff4
kind: code
status: active
weight: 0.2
tags: ["topic:patrickslist", "patrickslist", "topic:a11y", "a11y"]
summary: >
  Tests which places a home page search finds (typos in long words, exact short words, whole-word
  synonyms, names without punctuation) and the wording announced to screen readers after a search.
  Also: searchRecs, buildSearchIndex, Fuse threshold, matchCount, result count, WCAG 4.1.3, role status.
applies: changing patrickslist search matching, changing the search result announcement
seeded_questions:
  - "matchCount result count announcement test"
  - "Why does a short search word have to match exactly?"
@scry.entry.end */
import { describe, it, expect } from 'vitest'
import type { Recommendation } from '~/utils/types'
import { buildSearchIndex, matchCount, searchRecs } from './search'

const place = (slug: string, name: string, category: string, tags: string[], body_md = '') =>
  ({ id: slug, slug, name, category, tags, body_md, excerpt: null, address: null }) as unknown as Recommendation

const PLACES = [
  place('ottos', "Otto's Pizza", 'food', ['pizza']),
  place('peak', 'Piestewa Peak', 'outdoors', ['hiking']),
  place('casa', 'C.A.S.A. Tempe', 'drink', ['bar']),
  place('cartel', 'Coffee Cartel', 'coffee', ['coffee'], 'Good for a long afternoon.'),
  place('dark-side', 'Dark Side', 'drink', ['live-music', 'neighborhood-bar'], 'A delivery of zest.'),
  place('chino', 'Chino Bandido', 'food', ['fusion']),
  place('the-shop', 'The Shop', 'drink', ['microbrewery']),
]

describe('searchRecs', () => {
  const index = buildSearchIndex(PLACES)
  const find  = (q: string) => searchRecs(index, q, PLACES).map(r => r.slug)

  it('returns every place for a blank search', () => {
    expect(find('  ')).toHaveLength(PLACES.length)
  })

  it.each([
    ['pizza', ['ottos']],              // its synonym "pie" is not the start of Piestewa
    ['pizzza', ['ottos']],
    ['cofee', ['cartel']],
    ['piz', ['ottos']],                // while typing
    ['zoo', []],                       // short words are not matched loosely
    ['hike', ['peak']],
    ['music', ['dark-side']],
    ['casa', ['casa']],
    ['c.a.s.a', ['casa']],
  ])('%s finds %j', (q, slugs) => {
    expect(find(q)).toEqual(slugs)
  })

  it('puts the best match first when a phrase is misspelled', () => {
    expect(find('chino bandit')[0]).toBe('chino')
  })

  it('finds places through the synonyms of their tags', () => {
    expect(find('beer')).toContain('the-shop')
    expect(find('dive')).toContain('dark-side')
  })
})

describe('matchCount', () => {
  it('words the announcement for none, one and many', () => {
    expect(matchCount(0)).toBe('No places match')
    expect(matchCount(1)).toBe('1 place')
    expect(matchCount(25)).toBe('25 places')
  })
})
