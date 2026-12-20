/**
 * AI badge row component.
 *
 * Renders a slim animated row below the search input that shows the
 * current AI search state: loading spinner, toggle button, or status text.
 * Collapses to zero height when the query doesn't qualify.
 */

import { Loader, SparklesIcon } from 'lucide-react'
import type { AiBadgeState } from '~/lib/useAiSearch'
import { queryQualifies } from '~/lib/useAiSearch'

interface Props {
  state:   AiBadgeState
  showing: boolean
  onShow:  () => void
  query:   string
}

const statusStyle: React.CSSProperties = {
  color:         'var(--muted)',
  fontFamily:    'var(--font-sans)',
  fontSize:      '12px',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
}

export function AiBadgeRow({ state, showing, onShow, query }: Props) {
  const qualifies = queryQualifies(query)
  const opacity   = qualifies ? 1 : 0

  return (
    <div
      data-testid="ai-badge-row"
      aria-live="polite"
      style={{
        maxHeight:  qualifies ? '80px' : '0px',
        opacity,
        overflow:   'hidden',
        transition: 'max-height 150ms ease, opacity 150ms ease',
      }}
    >
      {qualifies && (
        <div className="ai-badge-row-inner">
          {state === 'loading' && (
            <>
              <Loader
                size={15}
                style={{ color: 'var(--muted)', flexShrink: 0, animation: 'spin 1s linear infinite' }}
              />
              <span style={statusStyle}>Finding the best recommendations…</span>
              <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
            </>
          )}
          {state === 'results' && (
            <button className="ai-badge-btn" onClick={onShow}>
              <SparklesIcon size={15} />
              <span>{showing ? 'Standard results' : 'Enhanced results'}</span>
            </button>
          )}
          {state === 'empty' && (
            <span style={statusStyle}>No enhanced results found</span>
          )}
          {state === 'error' && (
            <span style={statusStyle}>Enhanced search unavailable</span>
          )}
        </div>
      )}
    </div>
  )
}
