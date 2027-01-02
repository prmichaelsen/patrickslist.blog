/**
 * Client-side search helpers for patrickslist, used by the home page's search box.
 *
 * Typed words of five letters or more may be misspelled. Shorter typed words
 * must appear as typed, and synonyms must appear as whole words: a loose match
 * on "pie" or "zoo" reaches almost every place (smoke audit 2027-01-01).
 */

import Fuse, { type IFuseOptions } from 'fuse.js'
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

export interface SearchIndex {
  loose: Fuse<FuseDoc>
  exact: Fuse<FuseDoc>
}

const LOOSE_MIN_LENGTH = 5

// ── Index builder ─────────────────────────────────────────────────────────────

/** The name, plus its spelling without punctuation ("casa" finds C.A.S.A. Tempe). */
function searchableName(name: string): string {
  const plain = name.replace(/[^\p{L}\p{N}\s]/gu, '')
  return plain === name ? name : `${name} ${plain}`
}

export function buildSearchIndex(recs: Recommendation[]): SearchIndex {
  const docs: FuseDoc[] = recs.map(r => ({
    id:       r.id,
    name:     searchableName(r.name),
    tags:     expandTags(r.tags ?? []).join(' '),
    category: r.category,
    excerpt:  r.excerpt ?? '',
    body_md:  r.body_md ?? '',
    address:  r.address ?? '',
  }))
  const options: IFuseOptions<FuseDoc> = {
    includeScore:   true,
    ignoreLocation: true,
    keys: [
      { name: 'name',     weight: 3 },
      { name: 'tags',     weight: 2 },
      { name: 'category', weight: 1 },
      { name: 'excerpt',  weight: 1 },
      { name: 'body_md',  weight: 1 },
      { name: 'address',  weight: 0.5 },
    ],
  }
  return {
    loose: new Fuse(docs, { ...options, threshold: 0.35 }),
    exact: new Fuse(docs, { ...options, threshold: 0 }),
  }
}

// ── Query runner ──────────────────────────────────────────────────────────────

function hasWholeWord(doc: FuseDoc, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const word    = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu')
  return [doc.name, doc.tags, doc.category, doc.excerpt, doc.body_md, doc.address]
    .some(text => word.test(text))
}

export function searchRecs(
  index: SearchIndex,
  query: string,
  recs:  Recommendation[],
): Recommendation[] {
  const phrase = query.trim().toLowerCase()
  if (!phrase) return recs

  const typed    = new Set([phrase, ...phrase.split(/\s+/)])
  const synonyms = new Set([...typed].flatMap(expandTerm).filter(t => !typed.has(t)))
  const hits = [
    ...[...typed].flatMap(t => (t.length < LOOSE_MIN_LENGTH ? index.exact : index.loose).search(t)),
    ...[...synonyms].flatMap(t => index.exact.search(t).filter(hit => hasWholeWord(hit.item, t))),
  ]

  const scores = new Map<string, number>()
  for (const hit of hits) {
    const score = hit.score ?? 1
    if (score < (scores.get(hit.item.id) ?? Infinity)) scores.set(hit.item.id, score)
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
