/**
 * React hook for AI-enhanced search results.
 *
 * Calls POST /api/search-ai with a debounce and an in-memory cache.
 * Returns the current badge row state, the AI rec list, and
 * a toggle for showing/hiding AI results over standard results.
 */

import { useState, useEffect } from 'react'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AiRec {
  slug:   string
  name:   string
  reason: string
}

/** States the AI badge row cycles through for a qualifying query. */
export type AiBadgeState =
  | 'idle'      // query < 3 chars — badge row collapsed
  | 'loading'   // debounce elapsed, waiting for API
  | 'results'   // AI returned >= 1 rec
  | 'empty'     // AI returned 0 recs
  | 'error'     // cap hit or API error

// ── Helpers ───────────────────────────────────────────────────────────────────

export function normalizeQuery(q: string): string {
  return q.toLowerCase().trim().replace(/\s+/g, ' ')
}

export function queryQualifies(q: string): boolean {
  return q.trim().length >= 3
}

// ── In-memory response cache ──────────────────────────────────────────────────

const aiCache = new Map<string, AiRec[]>()

/** The query whose AI list was last shown, so coming back to the page shows it again. */
let lastShown: string | null = null

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useAiSearch(query: string) {
  const [state,        setState]        = useState<AiBadgeState>('idle')
  const [aiRecs,       setAiRecs]       = useState<AiRec[]>([])
  const [showingQuery, setShowingQuery] = useState<string | null>(lastShown)

  const norm    = normalizeQuery(query)
  const showing = showingQuery === norm && state === 'results' && aiRecs.length > 0

  useEffect(() => {
    if (!queryQualifies(query)) {
      // Reset to idle when the query stops qualifying; this mirrors an external input (the search box).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState('idle')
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
    // Set by the cleanup, so a reply for an earlier query is not shown.
    let stale = false
    const loadingTimer = setTimeout(() => setState('loading'), 50)
    const timer = setTimeout(async () => {
      clearTimeout(loadingTimer)
      try {
        const res  = await fetch('/api/search-ai', {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ query: n }),
        })
        const data = await res.json() as {
          recs?:   AiRec[]
          error?:  string
          capped?: boolean
          cached?: boolean
        }
        if (stale) {
          if (res.ok && !data.capped && !data.error && data.recs) aiCache.set(n, data.recs)
          return
        }
        // A failed or limited response still carries `recs: []`, so check the
        // status and the error field before treating the list as an answer.
        if (data.capped || !res.ok || data.error) {
          setState('error')
        } else if (data.recs) {
          aiCache.set(n, data.recs)
          setAiRecs(data.recs)
          setState(data.recs.length > 0 ? 'results' : 'empty')
        } else {
          setState('error')
        }
      } catch {
        if (!stale) setState('error')
      }
    }, 1000)
    return () => { stale = true; clearTimeout(loadingTimer); clearTimeout(timer) }
  }, [query])

  const setShowing = (val: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof val === 'function' ? val(showing) : val
    lastShown = next ? norm : null
    setShowingQuery(lastShown)
  }

  return { state, aiRecs, showing, setShowing }
}
