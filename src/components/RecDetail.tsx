/**
 * RecDetail — place detail panel content.
 *
 * Used inside a Modal by both Chat.tsx (desktop) and ask.tsx (mobile).
 */

import React from 'react'
import type { OpenRecData } from '~/lib/chat-storage'

function PinIcon() {
  return (
    <svg
      width="14" height="14" viewBox="0 0 14 14"
      fill="none" aria-hidden="true"
      style={{ flexShrink: 0, marginTop: '2px' }}
    >
      <path
        d="M7 1C4.79 1 3 2.79 3 5c0 3.5 4 8 4 8s4-4.5 4-8c0-2.21-1.79-4-4-4z"
        stroke="currentColor" strokeWidth="1.2" fill="none"
      />
      <circle cx="7" cy="5" r="1.2" stroke="currentColor" strokeWidth="1.2" fill="none" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M15 5L5 15M5 5l10 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

export function RecDetailContent({
  data,
  onClose,
}: {
  data:    OpenRecData
  onClose: () => void
}) {
  const rec = data.rec

  const mapsQuery = rec?.address
    ? encodeURIComponent(`${data.name}, ${rec.address}`)
    : encodeURIComponent(`${data.name} Tempe AZ`)
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`

  return (
    <>
      {/* Header */}
      <div style={{
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'space-between',
        padding:        '0 16px',
        height:         'var(--pl-header-h, 56px)',
        flexShrink:     0,
        borderBottom:   '2px solid var(--ink)',
        gap:            '8px',
      }}>
        <span
          id="rec-detail-title"
          style={{
            fontFamily:   'var(--font-display)',
            fontSize:     '20px',
            color:        'var(--ink)',
            overflow:     'hidden',
            textOverflow: 'ellipsis',
            whiteSpace:   'nowrap',
            lineHeight:   1,
          }}
        >
          {data.name}
        </span>
        <button
          onClick={onClose}
          aria-label="Close"
          style={{
            flexShrink:     0,
            width:          '44px',
            height:         '44px',
            display:        'flex',
            alignItems:     'center',
            justifyContent: 'center',
            background:     'none',
            border:         'none',
            cursor:         'pointer',
            color:          'var(--ink)',
          }}
        >
          <CloseIcon />
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 16px' }}>
        {/* Readable column: the overlay is full width on wide screens. */}
        <div style={{ maxWidth: '72ch', margin: '0 auto' }}>
          {data.loading && (
            <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>Loading…</p>
          )}
          {data.error && (
            <p style={{ color: 'var(--warn)', fontSize: '0.9rem' }}>
              Could not load place details.
            </p>
          )}

          {rec && !data.loading && (
            <>
              {rec.body_md && rec.body_md.trim() && (
                <div style={{ marginBottom: '16px' }}>
                  {rec.body_md.split(/\n\n+/).map(p => p.trim()).filter(Boolean).map((para, i) => (
                    <p
                      key={i}
                      style={{
                        margin:     '0 0 10px',
                        lineHeight: 1.65,
                        color:      'var(--ink)',
                        fontSize:   '0.95rem',
                        fontFamily: 'var(--font-reading)',
                      }}
                    >
                      {para}
                    </p>
                  ))}
                </div>
              )}

              {rec.address && (
                <div style={{
                  display:      'flex',
                  gap:          '6px',
                  alignItems:   'flex-start',
                  marginBottom: '12px',
                  fontSize:     '0.875rem',
                  color:        'var(--muted)',
                }}>
                  <PinIcon />
                  {rec.address}
                </div>
              )}

              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="pink-underline"
                style={{ fontSize: '0.875rem' }}
              >
                Open in Google Maps
              </a>
            </>
          )}

          {!rec && !data.loading && !data.error && (
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="pink-underline"
              style={{ fontSize: '0.875rem' }}
            >
              Open in Google Maps
            </a>
          )}
        </div>
      </div>
    </>
  )
}
