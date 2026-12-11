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
 * Ref names longer than others are matched first to avoid partial overlaps.
 */
export function renderTextWithRefs(
  text:       string,
  refs:       RecRef[] | undefined,
  onRecClick: (slug: string, name: string) => void,
): React.ReactNode[] {
  if (!refs || refs.length === 0) return renderSpans(text)

  const sorted  = [...refs].sort((a, b) => b.name.length - a.name.length)
  const pattern = sorted.map(r => escapeRe(r.name)).join('|')
  const regex   = new RegExp(`(${pattern})`)
  const parts   = text.split(regex)

  const nodes: React.ReactNode[] = []
  parts.forEach((part, i) => {
    if (!part) return
    const ref = sorted.find(r => r.name === part)
    if (ref) {
      nodes.push(
        <button
          key={`ref-${i}`}
          onClick={() => onRecClick(ref.slug, ref.name)}
          style={{
            color:          'var(--balance)',
            textDecoration: 'underline',
            background:     'none',
            border:         'none',
            padding:        0,
            font:           'inherit',
            cursor:         'pointer',
            display:        'inline',
          }}
          aria-label={`Open ${ref.name} details`}
        >
          {part}
        </button>,
      )
    } else {
      nodes.push(...renderSpans(part, i * 1000))
    }
  })
  return nodes
}
