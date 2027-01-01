/* @scry.entry
id: code.patrickslist-list-filter~92521f18
kind: code
status: active
weight: 0.4
tags: ["topic:patrickslist", "patrickslist", "topic:search", "search", "topic:url-state", "url-state"]
summary: >
  The home list's filter (search text and category) as URL search params, and the router's
  parseSearch and stringifySearch, which keep every value as text. Also: ListFilter,
  readListFilter, filterKey, ?q=, ?category=, validateSearch, numeric search text.
applies: changing the home page URL, adding a search param to a patrickslist route
seeded_questions:
  - "What search params does the patrickslist home page take?"
  - "patrickslist ?q= ?category= URL"
@scry.entry.end */
/** The home list's filter as it appears in the URL: `/?q=pizza&category=food`. */

import { stringifySearchWith } from '@tanstack/react-router'
import { CATEGORIES } from '~/utils/types'

/** Longest search text; /api/search-ai ignores anything longer. */
export const MAX_QUERY = 200

/** An absent field means "not filtered", so a plain `/` stays a plain `/`. */
export interface ListFilter {
  q?:        string
  category?: string
}

/** Reads untrusted search params. Unknown categories and blank text are dropped. */
export function readListFilter(search: Record<string, unknown>): ListFilter {
  const { q, category } = search
  return {
    q:        typeof q === 'string' && q.trim() ? q.slice(0, MAX_QUERY) : undefined,
    category: CATEGORIES.find(c => c === category),
  }
}

/** Equal for two filters that give the same URL. */
export function filterKey(filter: ListFilter): string {
  const { q, category } = readListFilter({ ...filter })
  return JSON.stringify([q ?? '', category ?? ''])
}

/**
 * The router's search parser. Every value stays the text the URL holds:
 * TanStack's default turns `?q=1.10` into the number 1.1.
 */
export function parseSearch(search: string): Record<string, string> {
  return Object.fromEntries(new URLSearchParams(search))
}

/** Writes strings as they are, with no quotes around ones that look like numbers. */
export const stringifySearch = stringifySearchWith(JSON.stringify)
