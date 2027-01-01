/**
 * Home page search bar + category filter row.
 */

import { useRef } from 'react'
import { MAX_QUERY } from '~/lib/list-filter'
import { useEarlyText } from '~/lib/useEarlyText'
import { CATEGORY_LABELS } from '~/utils/types'

interface CategoryCount {
  category: string
  count:    number
}

interface Props {
  q:           string
  onQChange:   (q: string) => void
  onQBlur:     () => void
  category:    string
  onCategory:  (c: string) => void
  recs:        { length: number }
  cats:        CategoryCount[]
}

export function SearchControls({ q, onQChange, onQBlur, category, onCategory, recs, cats }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  useEarlyText(inputRef, q, onQChange)

  return (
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
          ref={inputRef}
          type="search"
          value={q}
          onChange={e => onQChange(e.target.value)}
          onBlur={onQBlur}
          maxLength={MAX_QUERY}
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
          onClick={() => onCategory('')}
        >
          All{' '}
          <span style={{ fontFamily: 'var(--font-body)', fontSize: '12px', marginLeft: '4px' }}>
            {recs.length}
          </span>
        </button>
        {cats.map(c => (
          <button
            key={c.category}
            type="button"
            className="zine-filter-btn"
            aria-pressed={category === c.category}
            onClick={() => onCategory(category === c.category ? '' : c.category)}
          >
            {CATEGORY_LABELS[c.category] ?? c.category}
            <span style={{ fontFamily: 'var(--font-body)', fontSize: '12px', marginLeft: '4px' }}>
              {c.count}
            </span>
          </button>
        ))}
      </nav>
    </section>
  )
}
