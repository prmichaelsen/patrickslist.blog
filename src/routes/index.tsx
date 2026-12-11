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
    meta: seo({
      title:    "Patrick's List — Tempe, AZ",
      url:      SITE_ORIGIN + '/',
      image:    `${SITE_ORIGIN}/og-home.png`,
      imageAlt: "Patrick's List — places near Priest & University, Tempe AZ",
    }),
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

function searchRecs(fuse: Fuse<FuseDoc>, query: string, recs: Recommendation[]): Recommendation[] {
  if (!query.trim()) return recs
  const terms = new Set<string>([query])
  for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    terms.add(word)
    for (const t of expandTerm(word)) terms.add(t)
  }
  const scores = new Map<string, number>()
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

const aiCache = new Map<string, AiRec[]>()

function normalizeQuery(q: string): string {
  return q.toLowerCase().trim().replace(/\s+/g, ' ')
}

function queryQualifies(q: string): boolean {
  return q.trim().length >= 3
}

function useAiSearch(query: string) {
  const [state,   setState]   = useState<AiBadgeState>('idle')
  const [aiRecs,  setAiRecs]  = useState<AiRec[]>([])
  const [showingQuery, setShowingQuery] = useState<string | null>(null)

  const norm    = normalizeQuery(query)
  const showing = showingQuery === norm && state === 'results' && aiRecs.length > 0

  useEffect(() => {
    if (!queryQualifies(query)) {
      setState('idle') // eslint-disable-line react-hooks/set-state-in-effect
      setAiRecs([])
      return
    }
    const n = normalizeQuery(query)
    if (aiCache.has(n)) {
      const cached = aiCache.get(n)!
      setAiRecs(cached)
      setState(cached.length > 0 ? 'results' : 'empty')
      return
    }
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
  const qualifies = queryQualifies(query)
  const opacity   = qualifies ? 1 : 0

  return (
    <div
      data-testid="ai-badge-row"
      aria-live="polite"
      style={{
        maxHeight:  qualifies ? '80px' : '0px',
        opacity,
        overflow:   'hidden',
        transition: 'max-height 150ms ease, opacity 150ms ease',
      }}
    >
      {qualifies && (
        <div className="ai-badge-row-inner">
          {state === 'loading' && (
            <>
              <Loader
                size={15}
                style={{ color: 'var(--muted)', flexShrink: 0, animation: 'spin 1s linear infinite' }}
              />
              <span style={{ color: 'var(--muted)', fontFamily: 'var(--font-sans)', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Finding the best recommendations…
              </span>
              <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
            </>
          )}
          {state === 'results' && (
            <button className="ai-badge-btn" onClick={onShow}>
              <SparklesIcon size={15} />
              {showing ? 'Standard results' : 'Enhanced results'}
            </button>
          )}
          {state === 'empty' && (
            <span style={{ color: 'var(--muted)', fontFamily: 'var(--font-sans)', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              No enhanced results found
            </span>
          )}
          {state === 'error' && (
            <span style={{ color: 'var(--muted)', fontFamily: 'var(--font-sans)', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Enhanced search unavailable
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

  const fuse = useMemo(() => buildFuseIndex(recs), [recs])
  const { state: aiState, aiRecs, showing: aiShowing, setShowing: setAiShowing } = useAiSearch(q)

  const filtered: Recommendation[] = useMemo(() => {
    const catFiltered = category ? recs.filter(r => r.category === category) : recs
    if (!q.trim()) return catFiltered
    const hits = searchRecs(fuse, q, recs)
    return hits.filter(r => !category || r.category === category)
  }, [q, category, recs, fuse])

  const aiFiltered: Recommendation[] = React.useMemo(() => {
    if (!aiShowing || aiRecs.length === 0) return []
    const slugSet = new Set(aiRecs.map(a => a.slug))
    return recs.filter(r => slugSet.has(r.slug) && (!category || r.category === category))
  }, [aiShowing, aiRecs, recs, category])

  const displayList = aiShowing && aiRecs.length > 0 ? aiFiltered : filtered
  const aiReasonMap = new Map(aiRecs.map(a => [a.slug, a.reason]))

  return (
    <Layout>
      {/* ── Hero ────────────────────────────────────────────────────────── */}
      {/* overflowX:clip clips the .halftone-circle that extends right:-30px
          without creating a scroll container (safe for sticky header). */}
      <section style={{ position: 'relative', padding: '24px 0 36px', overflowX: 'clip' }}>
        <div className="halftone-circle" aria-hidden="true" />
        <h1 style={{
          fontFamily:    'var(--font-display)',
          fontWeight:    400,
          fontSize:      'clamp(64px, 19vw, 190px)',
          lineHeight:    0.86,
          margin:        0,
          transform:     'rotate(-3deg)',
          letterSpacing: '-0.01em',
          position:      'relative',
          zIndex:        1,
        }}>
          Patrick's<br />
          <span style={{
            display:    'inline-block',
            background: 'var(--fluo)',
            padding:    '0 0.12em',
            marginLeft: '0.3em',
            transform:  'rotate(2deg)',
            boxShadow:  '5px 5px 0 var(--ink)',
          }}>
            List
          </span>
        </h1>
        <div style={{
          display:     'inline-block',
          marginTop:   '28px',
          background:  'var(--ink)',
          color:       'var(--paper)',
          padding:     '10px 14px',
          transform:   'rotate(1deg)',
          fontFamily:  'var(--font-body)',
          fontSize:    '17px',
          maxWidth:    '30ch',
          position:    'relative',
          zIndex:      1,
        }}>
          Patrick's list of favorite places near Priest &amp; University in Tempe, AZ.
        </div>
      </section>

      {/* ── Controls: search + category filters ─────────────────────────── */}
      <section style={{ display: 'grid', gap: '18px', margin: '8px 0 32px' }}>
        {/* Search */}
        <label className="zine-search">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{ flexShrink: 0 }}
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="search..."
            aria-label="Search recommendations"
            autoComplete="off"
          />
        </label>

        {/* Category filters */}
        <nav className="zine-filters" aria-label="Categories">
          <button
            type="button"
            className="zine-filter-btn"
            aria-pressed={category === ''}
            onClick={() => setCategory('')}
          >
            All <span style={{ fontFamily: 'var(--font-body)', fontSize: '12px', marginLeft: '4px' }}>{recs.length}</span>
          </button>
          {cats.map(c => (
            <button
              key={c.category}
              type="button"
              className="zine-filter-btn"
              aria-pressed={category === c.category}
              onClick={() => setCategory(category === c.category ? '' : c.category)}
            >
              {CATEGORY_LABELS[c.category] ?? c.category}
              <span style={{ fontFamily: 'var(--font-body)', fontSize: '12px', marginLeft: '4px' }}>{c.count}</span>
            </button>
          ))}
        </nav>
      </section>

      {/* ── AI badge row ─────────────────────────────────────────────────── */}
      <AiBadgeRow
        state={aiState}
        showing={aiShowing}
        onShow={() => setAiShowing(s => !s)}
        query={q}
      />

      {/* ── Results grid ─────────────────────────────────────────────────── */}
      {displayList.length === 0 ? (
        <p className="zine-empty">
          No places match{q ? ` "${q}"` : ''}.
        </p>
      ) : (
        <div
          data-testid="results-list"
          className="rec-card-grid"
        >
          {displayList.map(rec => (
            <div key={rec.id} className="card-wrapper">
              <RecCard rec={rec} />
              {aiShowing && aiReasonMap.has(rec.slug) && (
                <p style={{
                  margin:     '8px 0 0 4px',
                  fontSize:   '0.78rem',
                  color:      'var(--muted)',
                  fontStyle:  'italic',
                  fontFamily: 'var(--font-body)',
                }}>
                  {aiReasonMap.get(rec.slug)}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </Layout>
  )
}
