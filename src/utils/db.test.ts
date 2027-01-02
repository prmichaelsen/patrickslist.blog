// @vitest-environment node
/* @scry.entry
id: code.patrickslist-db-visibility-test~e6895cc9
kind: code
status: active
weight: 0.3
tags: ["topic:patrickslist", "patrickslist", "topic:testing", "testing"]
summary: >
  Tests that draft and archived places stay hidden in every patrickslist read, against real SQLite.
  Also: db.ts, published filter, status = published, draft leak.
applies: changing a query in src/utils/db.ts
seeded_questions:
  - "What tests that draft places stay hidden on patrickslist?"
  - "published filter test"
@scry.entry.end */
/** Draft and archived places stay hidden in every read, run against real SQLite. */
import { describe, it, expect } from 'vitest'
import { placesD1 } from '~/test-sqlite-d1'
import {
  categoryCounts, getPublishedCardData, getPublishedUpdatedAt, getRecommendation,
  listAllForChat, listPublishedSlugs, listRecommendations,
} from './db'

const db = placesD1()
const slugs = (rows: Array<{ slug: string }>) => rows.map(r => r.slug)

describe('reads of places', () => {
  it('list only published places, with and without filters', async () => {
    for (const opts of [{}, { category: 'drink' }, { tag: 'patio' }, { q: 'bar' }]) {
      expect(slugs(await listRecommendations(db, opts))).toEqual(['published-bar'])
    }
    expect(slugs(await listAllForChat(db))).toEqual(['published-bar'])
    expect(slugs(await listPublishedSlugs(db))).toEqual(['published-bar'])
    expect(await categoryCounts(db)).toEqual([{ category: 'drink', count: 1 }])
  })

  it.each([getRecommendation, getPublishedCardData, getPublishedUpdatedAt])(
    '%o finds a published slug and no other', async (read) => {
      expect(await read(db, 'published-bar')).not.toBeNull()
      for (const slug of ['draft-bar', 'archived-bar', 'nope']) expect(await read(db, slug)).toBeNull()
    })

  it('apply each filter, and return tags as a list', async () => {
    for (const opts of [{ category: 'food' }, { tag: 'vegan' }, { q: 'sushi' }]) {
      expect(await listRecommendations(db, opts)).toEqual([])
    }
    expect((await getRecommendation(db, 'published-bar'))?.tags).toEqual(['patio'])
  })
})
