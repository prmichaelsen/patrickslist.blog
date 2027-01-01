import React from 'react'
import { Link } from '@tanstack/react-router'
import type { ListFilter } from '~/lib/list-filter'
import type { Recommendation } from '~/utils/types'
import { CATEGORY_LABELS } from '~/utils/types'

// pin SVG — inline for performance
const PIN_SVG = (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, marginTop: 2 }}
  >
    <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

export function RecCard({ rec, listFilter }: { rec: Recommendation; listFilter: ListFilter }) {
  const catLabel = CATEGORY_LABELS[rec.category] ?? rec.category

  return (
    <Link
      to="/r/$slug"
      params={{ slug: rec.slug }}
      state={{ listFilter }}
      className="rec-card"
    >
      <span className="rec-card-cat">{catLabel}</span>

      <h2 className="rec-card-h2">{rec.name}</h2>

      {rec.excerpt && (
        <p className="rec-card-excerpt">{rec.excerpt}</p>
      )}

      {rec.address && (
        <div className="rec-card-addr">
          {PIN_SVG}
          <span>{rec.address}</span>
        </div>
      )}

      {rec.tags && rec.tags.length > 0 && (
        <div className="rec-card-tags">
          {rec.tags.map(tag => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      )}
    </Link>
  )
}
