/**
 * MessageList — the scrollable messages area for Ask Pat.
 *
 * Shows welcome bubble + example badges when there are no messages,
 * renders message bubbles + ref chips for existing messages,
 * and shows the loading/error states.
 */

import React, { useEffect, useRef } from 'react'
import { WELCOME_TEXT } from '~/lib/chat-storage'
import { EXAMPLE_BADGES, renderTextWithRefs } from '~/lib/chat-render'
import type { Message, RecRef } from '~/lib/chat-storage'
import { focusComposer, fromKeyboard } from '~/lib/focus'
import { scrollBehavior } from '~/utils/motion'

export function MessageList({
  messages,
  loading,
  error,
  onBadgeTap,
  onRecClick,
  /** Optional extra style overrides on the scroll container. */
  style,
}: {
  messages:   Message[]
  loading:    boolean
  error:      string | null
  onBadgeTap: (text: string) => void
  onRecClick: (slug: string, name: string) => void
  style?:     React.CSSProperties
}) {
  const scrollRef = useRef<HTMLDivElement>(null)

  // Scroll to bottom on new messages or when loading state changes
  useEffect(() => {
    // Scroll the list itself: scrollIntoView also moves where the first Tab starts.
    const list = scrollRef.current
    list?.scrollTo?.({ top: list.scrollHeight, behavior: scrollBehavior() })
  }, [messages, loading])

  return (
    <div
      ref={scrollRef}
      style={{
        flex:                    1,
        overflowY:               'auto',
        minHeight:               0,
        padding:                 '16px',
        display:                 'flex',
        flexDirection:           'column',
        gap:                     '10px',
        WebkitOverflowScrolling: 'touch',
        overscrollBehavior:      'contain',
        ...style,
      }}
    >
      {/* Live region: a reply (or the Thinking… state) is added to this node
          whole, so a screen reader announces it once when it appears. It is
          not announced word by word, and nodes removed from it are silent.
          The error sits outside it, as its own alert, so it is not read twice. */}
      <div
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Conversation with Pat"
        style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
      >
      {/* ── Welcome state ─────────────────────────────────────────────────── */}
      {messages.length === 0 && !loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
            <div className="chat-welcome-bubble">{WELCOME_TEXT}</div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingLeft: '2px' }}>
            {EXAMPLE_BADGES.map(({ label, Icon }) => (
              <button
                key={label}
                onClick={(e) => {
                  if (fromKeyboard(e)) focusComposer(e.currentTarget)
                  onBadgeTap(label)
                }}
                className="chat-example-badge"
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Messages ──────────────────────────────────────────────────────── */}
      {messages.map((msg, i) => (
        <div
          key={i}
          style={{
            display:       'flex',
            flexDirection: 'column',
            alignItems:    msg.role === 'user' ? 'flex-end' : 'flex-start',
          }}
        >
          <div className={msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}>
            {msg.role === 'assistant'
              ? renderTextWithRefs(msg.text, msg.refs as RecRef[] | undefined, onRecClick)
              : msg.text}
          </div>
          {/* Ref chips below AI messages */}
          {msg.role === 'assistant' && msg.refs && msg.refs.length > 0 && (
            <div style={{
              display:    'flex',
              flexWrap:   'wrap',
              gap:        '6px',
              marginTop:  '6px',
              maxWidth:   '85%',
            }}>
              {(msg.refs as RecRef[]).map(ref => (
                <button
                  key={ref.slug}
                  onClick={() => onRecClick(ref.slug, ref.name)}
                  className="chat-ref-chip"
                >
                  {ref.name}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* ── Loading ───────────────────────────────────────────────────────── */}
      {loading && <div className="chat-bubble-thinking">Thinking…</div>}
      </div>

      {/* ── Error ─────────────────────────────────────────────────────────── */}
      {error && (
        <p role="alert" style={{ color: 'var(--warn)', fontSize: '0.8rem', alignSelf: 'flex-start' }}>
          {error}
        </p>
      )}
    </div>
  )
}
