import React from 'react'
import { Link } from '@tanstack/react-router'
import type { Recommendation } from '~/utils/types'
import { CATEGORY_LABELS } from '~/utils/types'

export function RecCard({ rec }: { rec: Recommendation }) {
  return (
    <Link
      to="/r/$slug"
      params={{ slug: rec.slug }}
      style={{ textDecoration: 'none', display: 'block' }}
    >
      <article style={{
        background: 'var(--surface)',
        border: '1px solid var(--line)',
        borderRadius: '10px',
        padding: '16px',
        cursor: 'pointer',
        transition: 'border-color 0.15s',
      }}
        onMouseEnter={e => (e.currentTarget.style.borderColor = 'var(--balance)')}
        onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--line)')}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '4px' }}>
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: 'var(--ink)' }}>
            {rec.name}
          </h2>
          <span style={{
            fontSize: '0.72rem',
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--draw)',
            flexShrink: 0,
          }}>
            {CATEGORY_LABELS[rec.category] ?? rec.category}
          </span>
        </div>
        {rec.excerpt && (
          <p style={{ margin: '4px 0 0', fontSize: '0.9rem', color: 'var(--muted)', lineHeight: 1.5 }}>
            {rec.excerpt}
          </p>
        )}
        {rec.address && (
          <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: 'var(--muted)' }}>
            {rec.address}
          </p>
        )}
        {rec.tags && rec.tags.length > 0 && (
          <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {rec.tags.map(tag => (
              <span key={tag} style={{
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '99px',
                background: 'var(--bg)',
                border: '1px solid var(--line)',
                color: 'var(--muted)',
              }}>
                {tag}
              </span>
            ))}
          </div>
        )}
      </article>
    </Link>
  )
}
