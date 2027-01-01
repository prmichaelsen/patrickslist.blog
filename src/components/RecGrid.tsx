/**
 * Results grid for the home page.
 *
 * Renders a responsive card grid over the filtered rec list.
 * When AI results are showing, displays each card's AI reason below it.
 */

import type { ListFilter } from '~/lib/list-filter'
import type { Recommendation } from '~/utils/types'
import { RecCard } from '~/components/RecCard'

interface Props {
  recs:        Recommendation[]
  query:       string
  /** What the list is filtered by, so a place page can link back to it. */
  filter:      ListFilter
  aiShowing:   boolean
  aiReasonMap: Map<string, string>
}

export function RecGrid({ recs, query, filter, aiShowing, aiReasonMap }: Props) {
  if (recs.length === 0) {
    return (
      <p className="zine-empty">
        No places match{query ? ` "${query}"` : ''}.
      </p>
    )
  }

  return (
    <div data-testid="results-list" className="rec-card-grid">
      {recs.map(rec => (
        <div key={rec.id} className="card-wrapper">
          <RecCard rec={rec} listFilter={filter} />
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
  )
}
