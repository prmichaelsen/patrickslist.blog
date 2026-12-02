import React, { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { listRecommendations, categoryCounts } from '~/utils/db'
import { CATEGORY_LABELS } from '~/utils/types'
import { Layout } from '~/components/Layout'
import { RecCard } from '~/components/RecCard'
import { ChatBox } from '~/components/ChatBox'
import { seo } from '~/utils/seo'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: seo({ title: "Patrick's List — Tempe, AZ" }),
  }),
  loader: async () => {
    const env = globalThis.__env__
    if (!env) throw new Error('No env')
    const [recs, cats] = await Promise.all([
      listRecommendations(env.DB),
      categoryCounts(env.DB),
    ])
    return { recs, cats }
  },
  component: HomePage,
})

function HomePage() {
  const { recs, cats } = Route.useLoaderData()
  const [q, setQ]           = useState('')
  const [category, setCategory] = useState('')
  const chatEnabled = typeof window !== 'undefined'
    ? document.cookie.includes('chat_enabled=1') || true  // show by default
    : true

  const filtered = recs.filter(r => {
    if (category && r.category !== category) return false
    if (q) {
      const lq = q.toLowerCase()
      return (
        r.name.toLowerCase().includes(lq) ||
        (r.excerpt ?? '').toLowerCase().includes(lq) ||
        (r.body_md ?? '').toLowerCase().includes(lq)
      )
    }
    return true
  })

  return (
    <Layout>
      <div style={{ marginBottom: '20px' }}>
        <h1 style={{ margin: '0 0 4px', fontSize: '1.4rem', fontWeight: 700, color: 'var(--ink)' }}>
          Patrick's picks
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          The good stuff near Priest &amp; University in Tempe.
        </p>
      </div>

      <ChatBox />

      {/* Search */}
      <div style={{ marginBottom: '12px' }}>
        <input
          type="search"
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search…"
          aria-label="Search recommendations"
          style={{
            width: '100%',
            padding: '10px 14px',
            fontSize: 'max(16px, 1rem)',
            border: '1px solid var(--line)',
            borderRadius: '8px',
            background: 'var(--surface)',
            color: 'var(--ink)',
          }}
        />
      </div>

      {/* Category filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px' }}>
        <button
          onClick={() => setCategory('')}
          style={{
            padding: '5px 14px',
            borderRadius: '99px',
            border: '1px solid',
            borderColor: category === '' ? 'var(--balance)' : 'var(--line)',
            background: category === '' ? 'var(--balance)' : 'var(--surface)',
            color: category === '' ? '#fff' : 'var(--ink)',
            fontSize: '0.8rem',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          All ({recs.length})
        </button>
        {cats.map(c => (
          <button
            key={c.category}
            onClick={() => setCategory(category === c.category ? '' : c.category)}
            style={{
              padding: '5px 14px',
              borderRadius: '99px',
              border: '1px solid',
              borderColor: category === c.category ? 'var(--balance)' : 'var(--line)',
              background: category === c.category ? 'var(--balance)' : 'var(--surface)',
              color: category === c.category ? '#fff' : 'var(--ink)',
              fontSize: '0.8rem',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            {CATEGORY_LABELS[c.category] ?? c.category} ({c.count})
          </button>
        ))}
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <p style={{ color: 'var(--muted)', textAlign: 'center', marginTop: '40px' }}>
          No results{q ? ` for "${q}"` : ''}.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {filtered.map(rec => (
            <RecCard key={rec.id} rec={rec} />
          ))}
        </div>
      )}
    </Layout>
  )
}
