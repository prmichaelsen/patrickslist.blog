/* @scry.entry
id: code.patrickslist-use-list-filter~b9fb61f5
kind: code
status: active
weight: 0.4
tags: ["topic:patrickslist", "patrickslist", "topic:search", "search", "topic:url-state", "url-state"]
summary: >
  Hook that holds the home list's search text and category and mirrors them into the URL, so they
  survive Back, a reload and a shared link. Also: useListFilter, Back button loses search, debounce,
  replaceState limit, flush on blur.
applies: changing home page search or category state, debugging a search that resets
seeded_questions:
  - "Why does the patrickslist search survive the Back button?"
  - "patrickslist search state URL debounce"
@scry.entry.end */
/**
 * The home list's search text and category, mirrored into the URL so they
 * survive Back, a reload and a shared link.
 *
 * The boxes are driven by local state, because router state arrives late and
 * would drop keystrokes. The URL follows after a pause in typing: Safari
 * refuses more than 100 history writes in 30 seconds.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { filterKey, readListFilter, type ListFilter } from './list-filter'

const WRITE_DELAY_MS = 250

export function useListFilter() {
  const navigate = useNavigate()
  const search   = useSearch({ from: '/' })
  const [filter, setFilter] = useState<ListFilter>(search)

  const urlKey  = filterKey(search)
  const key     = filterKey(filter)
  const seenUrl = useRef(urlKey)
  // Filters written to the URL that the router has not reported back yet.
  const pending = useRef<string[]>([])

  // The URL changed. Ours: nothing to do. Otherwise (the logo link, Back to
  // an earlier list) the boxes follow it.
  useEffect(() => {
    if (urlKey === seenUrl.current) return
    seenUrl.current = urlKey
    const mine = pending.current.indexOf(urlKey)
    if (mine >= 0) {
      pending.current.splice(0, mine + 1)
    } else {
      pending.current = []
      setFilter(search) // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, [urlKey, search])

  /** Writes the filter to the URL now, if it is not there yet. */
  const flush = useCallback(() => {
    if (key === (pending.current.at(-1) ?? seenUrl.current)) return
    // Already leaving for another page: a write now would cancel that.
    if (window.location.pathname !== '/') return
    pending.current.push(key)
    void navigate({ to: '/', search: readListFilter({ ...filter }), replace: true, resetScroll: false })
  }, [key, filter, navigate])

  useEffect(() => {
    const timer = setTimeout(flush, WRITE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [flush])

  return {
    filter,
    q:           filter.q ?? '',
    category:    filter.category ?? '',
    setQ:        useCallback((q: string) => setFilter(f => ({ ...f, q })), []),
    setCategory: useCallback((category: string) => setFilter(f => ({ ...f, category })), []),
    flush,
  }
}
