import React, { useState, useEffect, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import Fuse from 'fuse.js'
import { Loader, SparklesIcon } from 'lucide-react'
import { CATEGORY_LABELS } from '~/utils/types'
import type { Recommendation } from '~/utils/types'
import { Layout } from '~/components/Layout'
import { RecCard } from '~/components/RecCard'
import { seo, SITE_ORIGIN } from '~/utils/seo'
import { getHomeDataFn } from '~/utils/serverFns'
import { expandTags, expandTerm } from '~/data/synonyms'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: seo({ title: "Patrick's List — Tempe, AZ", url: SITE_ORIGIN + '/' }),
    links: [{ rel: 'canonical', href: SITE_ORIGIN + '/' }],
  }),
  loader: async () => getHomeDataFn(),
  component: HomePage,
})

// ── Types ─────────────────────────────────────────────────────────────────────

interface AiRec {
  slug: string
  name: string
  reason: string
}

/** States the AI badge row cycles through for a qualifying query. */
type AiBadgeState =
  | 'idle'      // query < 3 chars — badge row collapsed
  | 'loading'   // debounce elapsed, waiting for API
  | 'results'   // AI returned ≥1 rec
  | 'empty'     // AI returned 0 recs
  | 'error'     // cap hit or API error

// ── Fuse index builder ────────────────────────────────────────────────────────

interface FuseDoc {
  id: string
  name: string
  tags: string
  category: string
  excerpt: string
  body_md: string
  address: string
}

/**
 * Run multiple Fuse searches — one for the full original query (typo-tolerant
 * name matching) and one per expanded term of each word (synonym tag matching).
 * Union results by best score so "dive" finds recs tagged "neighborhood-bar".
 */
function searchRecs(fuse: Fuse<FuseDoc>, query: string, recs: Recommendation[]): Recommendation[] {
  if (!query.trim()) return recs

  const terms = new Set<string>([query]) // original full query first
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    terms.add(word)
    for (const t of expandTerm(word)) terms.add(t)
  }

  const scores = new Map<string, number>() // id → best score (lower = better)
  for (const term of terms) {
    for (const hit of fuse.search(term)) {
      const s = hit.score ?? 1
      const prev = scores.get(hit.item.id)
      if (prev === undefined || s < prev) scores.set(hit.item.id, s)
    }
  }

  return Array.from(scores.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => recs.find(r => r.id === id)!)
    .filter(Boolean)
}

function buildFuseIndex(recs: Recommendation[]): Fuse<FuseDoc> {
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
    includeScore: true,
    threshold:    0.35,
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

// ── AI search hook ────────────────────────────────────────────────────────────

/** Session-level in-memory cache: normalizedQuery → AiRec[] */
const aiCache = new Map<string, AiRec[]>()

function normalizeQuery(q: string): string {
  return q.toLowerCase().trim().replace(/\s+/g, ' ')
}

/** Returns true when the badge slot should be shown (query qualifies). */
function queryQualifies(q: string): boolean {
  return q.trim().length >= 3
}

function useAiSearch(query: string) {
  const [state,   setState]   = useState<AiBadgeState>('idle')
  const [aiRecs,  setAiRecs]  = useState<AiRec[]>([])
  // showingQuery tracks which normalized query the user clicked "Show" for
  const [showingQuery, setShowingQuery] = useState<string | null>(null)

  // showing = user has clicked Show AND the query hasn't changed
  const norm    = normalizeQuery(query)
  const showing = showingQuery === norm && state === 'results' && aiRecs.length > 0

  // Fire AI search after 1s debounce for qualifying queries.
  // State updates inside timers (async paths) are always fine.
  useEffect(() => {
    if (!queryQualifies(query)) {
      setState('idle') // eslint-disable-line react-hooks/set-state-in-effect
      setAiRecs([])
      return
    }

    const n = normalizeQuery(query)

    // Cache hit: show immediately (no debounce needed)
    if (aiCache.has(n)) {
      const cached = aiCache.get(n)!
      setAiRecs(cached)
      setState(cached.length > 0 ? 'results' : 'empty')
      return
    }

    // Two-timer: 50ms → show loading (reserves badge slot), 1s → fetch
    const loadingTimer = setTimeout(() => setState('loading'), 50)
    const timer = setTimeout(async () => {
      clearTimeout(loadingTimer)
      try {
        const res = await fetch('/api/search-ai', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ query: n }),
        })
        const data = await res.json() as {
          recs?:    AiRec[]
          error?:   string
          capped?:  boolean
          cached?:  boolean
        }
        if (data.capped) {
          setState('error')
        } else if (data.recs) {
          aiCache.set(n, data.recs)
          setAiRecs(data.recs)
          setState(data.recs.length > 0 ? 'results' : 'empty')
        } else {
          setState('error')
        }
      } catch {
        setState('error')
      }
    }, 1000)

    return () => { clearTimeout(loadingTimer); clearTimeout(timer) }
  }, [query])

  const setShowing = (val: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof val === 'function' ? val(showing) : val
    setShowingQuery(next ? norm : null)
  }

  return { state, aiRecs, showing, setShowing }
}

// ── AI badge row ──────────────────────────────────────────────────────────────

function AiBadgeRow({
  state,
  showing,
  onShow,
  query,
}: {
  state:   AiBadgeState
  showing: boolean
  onShow:  () => void
  query:   string
}) {
  // The row is always rendered when query qualifies; height collapses to 0
  // only when query is empty (< 3 chars), animated over 150ms.
  const qualifies = queryQualifies(query)
  const opacity   = qualifies ? 1 : 0

  return (
    <div
      data-testid="ai-badge-row"
      aria-live="polite"
      style={{
        maxHeight:    qualifies ? '80px' : '0px',
        opacity,
        overflow:     'hidden',
        transition:   'max-height 150ms ease, opacity 150ms ease',
        marginBottom: qualifies ? '12px' : '0px',
      }}
    >
      {qualifies && (
        <div style={{
          display:      'flex',
          alignItems:   'center',
          gap:          '8px',
          padding:      '8px 12px',
          borderRadius: '8px',
          border:       '1px solid var(--line)',
          background:   'var(--surface)',
          minHeight:    '40px',
        }}>
          {state === 'loading' && (
            <>
              <Loader
                size={15}
                style={{
                  color:     'var(--muted)',
                  flexShrink: 0,
                  animation: 'spin 1s linear infinite',
                }}
              />
              <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
                Finding the best recommendations…
              </span>
              <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
            </>
          )}
          {state === 'results' && !showing && (
            <button
              onClick={onShow}
              style={{
                display:     'flex',
                alignItems:  'center',
                gap:         '6px',
                background:  'none',
                border:      'none',
                cursor:      'pointer',
                color:       'var(--balance)',
                fontSize:    '0.85rem',
                fontWeight:  500,
                padding:     0,
              }}
            >
              <SparklesIcon size={15} />
              Show enhanced search results
            </button>
          )}
          {state === 'results' && showing && (
            <button
              onClick={onShow}
              style={{
                display:     'flex',
                alignItems:  'center',
                gap:         '6px',
                background:  'none',
                border:      'none',
                cursor:      'pointer',
                color:       'var(--balance)',
                fontSize:    '0.85rem',
                fontWeight:  500,
                padding:     0,
              }}
            >
              <SparklesIcon size={15} />
              Show standard results
            </button>
          )}
          {state === 'empty' && (
            <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              No enhanced search results found
            </span>
          )}
          {state === 'error' && (
            <span style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>
              Enhanced search unavailable right now
            </span>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

function HomePage() {
  const { recs, cats } = Route.useLoaderData()

  const [q,        setQ]        = useState('')
  const [category, setCategory] = useState('')

  // Fuse index — built once (recs are static after SSR)
  const fuse = useMemo(() => buildFuseIndex(recs), [recs])

  // AI badge
  const { state: aiState, aiRecs, showing: aiShowing, setShowing: setAiShowing } = useAiSearch(q)

  // Fuse search + category filter
  const filtered: Recommendation[] = useMemo(() => {
    // Filter by category first (applies regardless of search)
    const catFiltered = category
      ? recs.filter(r => r.category === category)
      : recs

    if (!q.trim()) return catFiltered

    // Multi-search: original query + each expanded term → union by best score
    const hits = searchRecs(fuse, q, recs)
    return hits.filter(r => !category || r.category === category)
  }, [q, category, recs, fuse])

  // AI-enhanced results list (filtered by category too)
  const aiFiltered: Recommendation[] = React.useMemo(() => {
    if (!aiShowing || aiRecs.length === 0) return []
    const slugSet = new Set(aiRecs.map(a => a.slug))
    return recs.filter(r => slugSet.has(r.slug) && (!category || r.category === category))
  }, [aiShowing, aiRecs, recs, category])

  // The displayed list depends on whether the user is viewing AI or standard results
  const displayList = aiShowing && aiRecs.length > 0 ? aiFiltered : filtered
  const aiReasonMap = new Map(aiRecs.map(a => [a.slug, a.reason]))

  return (
    <Layout>
      {/* Search */}
      <div style={{ marginBottom: '12px' }}>
        <input
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search…"
          aria-label="Search recommendations"
          style={{
            width:        '100%',
            padding:      '10px 14px',
            fontSize:     'max(16px, 1rem)',
            border:       '1px solid var(--line)',
            borderRadius: '8px',
            background:   'var(--surface)',
            color:        'var(--ink)',
          }}
        />
      </div>

      {/* Category filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
        <button
          onClick={() => setCategory('')}
          style={{
            padding:     '5px 14px',
            borderRadius:'99px',
            border:      '1px solid',
            borderColor: category === '' ? 'var(--balance)' : 'var(--line)',
            background:  category === '' ? 'var(--balance)' : 'var(--surface)',
            color:       category === '' ? '#fff' : 'var(--ink)',
            fontSize:    '0.8rem',
            fontWeight:  500,
            cursor:      'pointer',
          }}
        >
          All ({recs.length})
        </button>
        {cats.map(c => (
          <button
            key={c.category}
            onClick={() => setCategory(category === c.category ? '' : c.category)}
            style={{
              padding:     '5px 14px',
              borderRadius:'99px',
              border:      '1px solid',
              borderColor: category === c.category ? 'var(--balance)' : 'var(--line)',
              background:  category === c.category ? 'var(--balance)' : 'var(--surface)',
              color:       category === c.category ? '#fff' : 'var(--ink)',
              fontSize:    '0.8rem',
              fontWeight:  500,
              cursor:      'pointer',
            }}
          >
            {CATEGORY_LABELS[c.category] ?? c.category} ({c.count})
          </button>
        ))}
      </div>

      {/* AI badge row — below category chips; always rendered when query qualifies; never jumps */}
      <AiBadgeRow
        state={aiState}
        showing={aiShowing}
        onShow={() => setAiShowing(s => !s)}
        query={q}
      />

      {/* Results */}
      {displayList.length === 0 ? (
        <p style={{ color: 'var(--muted)', textAlign: 'center', marginTop: '40px' }}>
          No results{q ? ` for "${q}"` : ''}.
        </p>
      ) : (
        <div
          data-testid="results-list"
          style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
        >
          {displayList.map(rec => (
            <div key={rec.id}>
              <RecCard rec={rec} />
              {aiShowing && aiReasonMap.has(rec.slug) && (
                <div style={{
                  margin:       '4px 0 0 4px',
                  fontSize:     '0.8rem',
                  color:        'var(--muted)',
                  fontStyle:    'italic',
                }}>
                  {aiReasonMap.get(rec.slug)}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Layout>
  )
}
