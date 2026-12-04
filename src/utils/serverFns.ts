// Server functions — wrap every D1 read so loaders work during both SSR
// and client-side navigation. TanStack Router re-runs loaders in the browser
// on client-side nav; globalThis.__env__ only exists server-side. Using
// createServerFn ensures the handler always executes on the server.

import { createServerFn } from '@tanstack/react-start'
import { listRecommendations, getRecommendation, categoryCounts } from './db'
import type { Recommendation } from './types'

/** Home page data: all published recs + category counts. */
export const getHomeDataFn = createServerFn({ method: 'GET' })
  .handler(async (): Promise<{
    recs: Recommendation[]
    cats: Array<{ category: string; count: number }>
  }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const [recs, cats] = await Promise.all([
      listRecommendations(env.DB),
      categoryCounts(env.DB),
    ])
    return { recs, cats }
  })

/** Detail page data: single published rec by slug + env-driven metadata. */
export const getRecBySlugFn = createServerFn({ method: 'GET' })
  .validator((data: { slug: string }) => data)
  .handler(async ({ data }): Promise<{ rec: Recommendation | null; mapsKey: string | null }> => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const rec = await getRecommendation(env.DB, data.slug)
    return { rec, mapsKey: env.GOOGLE_MAPS_KEY ?? null }
  })
