import React, { useState, useMemo } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Layout } from '~/components/Layout'
import { HomeHero } from '~/components/HomeHero'
import { SearchControls } from '~/components/SearchControls'
import { AiBadgeRow } from '~/components/AiBadgeRow'
import { RecGrid } from '~/components/RecGrid'
import { buildFuseIndex, matchCount, pickRanked, searchRecs } from '~/lib/search'
import { useAiSearch } from '~/lib/useAiSearch'
import { seo, SITE_ORIGIN } from '~/utils/seo'
import { getHomeDataFn } from '~/utils/serverFns'
import type { Recommendation } from '~/utils/types'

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

function HomePage() {
  const { recs, cats } = Route.useLoaderData()

  const [q,        setQ]        = useState('')
  const [category, setCategory] = useState('')

  const fuse = useMemo(() => buildFuseIndex(recs), [recs])

  const { state: aiState, aiRecs, showing: aiShowing, setShowing: setAiShowing } =
    useAiSearch(q)

  const filtered: Recommendation[] = useMemo(() => {
    const catFiltered = category ? recs.filter(r => r.category === category) : recs
    if (!q.trim()) return catFiltered
    const hits = searchRecs(fuse, q, recs)
    return hits.filter(r => !category || r.category === category)
  }, [q, category, recs, fuse])

  const aiFiltered: Recommendation[] = React.useMemo(() => {
    if (!aiShowing || aiRecs.length === 0) return []
    return pickRanked(recs, aiRecs.map(a => a.slug)).filter(r => !category || r.category === category)
  }, [aiShowing, aiRecs, recs, category])

  const displayList  = aiShowing && aiRecs.length > 0 ? aiFiltered : filtered
  const aiReasonMap  = new Map(aiRecs.map(a => [a.slug, a.reason]))

  return (
    <Layout>
      <HomeHero />
      <SearchControls
        q={q}
        onQChange={setQ}
        category={category}
        onCategory={setCategory}
        recs={recs}
        cats={cats}
      />
      <AiBadgeRow
        state={aiState}
        showing={aiShowing}
        onShow={() => setAiShowing(s => !s)}
        query={q}
      />
      {/* Always mounted, so a screen reader hears the count change (WCAG 4.1.3). */}
      <p role="status" className="sr-only">
        {q.trim() || category ? matchCount(displayList.length) : ''}
      </p>
      <RecGrid
        recs={displayList}
        query={q}
        aiShowing={aiShowing}
        aiReasonMap={aiReasonMap}
      />
    </Layout>
  )
}
