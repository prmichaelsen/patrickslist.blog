/**
 * React-side chat rendering helpers and display constants.
 *
 * Used by Chat.tsx (desktop panel) and ask.tsx (mobile page).
 */

import React from 'react'
import { Beer, Music, Mountain } from 'lucide-react'
import type { RecRef } from './chat-storage'

// ── Example badges (welcome screen) ──────────────────────────────────────────

export interface ExampleBadge {
  label: string
  Icon:  React.ComponentType<{ size: number }>
}

export const EXAMPLE_BADGES: ExampleBadge[] = [
  { label: 'Craft beers',  Icon: Beer     },
  { label: 'Music venues', Icon: Music    },
  { label: 'Outdoors',     Icon: Mountain },
]

// ── Text rendering ────────────────────────────────────────────────────────────

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Render plain markdown-ish spans: **bold**, line breaks. */
export function renderSpans(text: string, keyOff = 0): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\n)/g).map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) {
      return <strong key={keyOff + i}>{p.slice(2, -2)}</strong>
    }
    if (p === '\n') return <br key={keyOff + i} />
    return p || null
  })
}

/**
 * Render an AI message text, turning each ref name into an inline button.
 * Bold is split off first, so a ref name inside **bold** keeps its bold.
 */
export function renderTextWithRefs(
  text:       string,
  refs:       RecRef[] | undefined,
  onRecClick: (slug: string, name: string) => void,
): React.ReactNode[] {
  if (!refs || refs.length === 0) return renderSpans(text)

  // Longer names are matched first to avoid partial overlaps.
  const sorted  = [...refs].sort((a, b) => b.name.length - a.name.length)
  const regex   = new RegExp(`(${sorted.map(r => escapeRe(r.name)).join('|')})`)

  function withRefs(segment: string, keyOff: number): React.ReactNode[] {
    return segment.split(regex).flatMap((part, i): React.ReactNode[] => {
      if (!part) return []
      const ref = sorted.find(r => r.name === part)
      if (!ref) return renderSpans(part, keyOff + i * 1000)
      return [
        <button
          key={`ref-${keyOff}-${i}`}
          onClick={() => onRecClick(ref.slug, ref.name)}
          className="chat-ref-link"
          aria-label={`Open ${ref.name} details`}
        >
          {part}
        </button>,
      ]
    })
  }

  return text.split(/(\*\*[^*\n]+\*\*)/g).flatMap((segment, i): React.ReactNode[] => {
    const keyOff = i * 1_000_000
    if (/^\*\*[^*\n]+\*\*$/.test(segment)) {
      return [<strong key={`b-${i}`}>{withRefs(segment.slice(2, -2), keyOff)}</strong>]
    }
    return withRefs(segment, keyOff)
  })
}
