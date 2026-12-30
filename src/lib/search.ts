/**
 * Client-side fuzzy search helpers for patrickslist.
 *
 * Builds and queries a Fuse.js index over the recommendations list.
 * Used by the index route's search input.
 */

import Fuse from 'fuse.js'
import type { Recommendation } from '~/utils/types'
import { expandTags, expandTerm } from '~/data/synonyms'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface FuseDoc {
  id:       string
  name:     string
  tags:     string
  category: string
  excerpt:  string
  body_md:  string
  address:  string
}

// ── Index builder ─────────────────────────────────────────────────────────────

export function buildFuseIndex(recs: Recommendation[]): Fuse<FuseDoc> {
  const docs: FuseDoc[] = recs.map(r => ({
    id:       r.id,
    name:     r.name,
    tags:     expandTags(r.tags ?? []).join(' '),
    category: r.category,
    excerpt:  r.excerpt ?? '',
    body_md:  r.body_md ?? '',
    address:  r.address ?? '',
  }))
  return new Fuse(docs, {
    includeScore:   true,
    threshold:      0.35,
    ignoreLocation: true,
    keys: [
      { name: 'name',     weight: 3 },
      { name: 'tags',     weight: 2 },
      { name: 'category', weight: 1 },
      { name: 'excerpt',  weight: 1 },
      { name: 'body_md',  weight: 1 },
      { name: 'address',  weight: 0.5 },
    ],
  })
}

// ── Query runner ──────────────────────────────────────────────────────────────

export function searchRecs(
  fuse:  Fuse<FuseDoc>,
  query: string,
  recs:  Recommendation[],
): Recommendation[] {
  if (!query.trim()) return recs
  const terms = new Set<string>([query])
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    terms.add(word)
    for (const t of expandTerm(word)) terms.add(t)
  }
  const scores = new Map<string, number>()
  for (const term of terms) {
    for (const hit of fuse.search(term)) {
      const s    = hit.score ?? 1
      const prev = scores.get(hit.item.id)
      if (prev === undefined || s < prev) scores.set(hit.item.id, s)
    }
  }
  return Array.from(scores.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => recs.find(r => r.id === id)!)
    .filter(Boolean)
}

/** The recs named by `slugs`, in that order (best first). Unknown slugs are skipped. */
export function pickRanked<T extends { slug: string }>(recs: T[], slugs: string[]): T[] {
  const bySlug = new Map(recs.map(r => [r.slug, r]))
  return [...new Set(slugs)].flatMap(slug => bySlug.get(slug) ?? [])
}

/** What the home page announces after a search or filter change. */
export function matchCount(n: number): string {
  if (n === 0) return 'No places match'
  return n === 1 ? '1 place' : `${n} places`
}
