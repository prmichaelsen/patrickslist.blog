/**
 * Composer — the chat input bar (textarea + send button).
 *
 * Used by ChatContent (desktop panel) and ask.tsx (mobile page).
 */

import React, { useRef } from 'react'
import { Send } from 'lucide-react'
import { useEarlyText } from '~/lib/useEarlyText'

export function Composer({
  value,
  loading,
  onChange,
  onSend,
  style,
}: {
  value:    string
  loading:  boolean
  onChange: (val: string) => void
  onSend:   () => void
  style?:   React.CSSProperties
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  useEarlyText(textareaRef, value, onChange)

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const ta = e.target
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`
    onChange(ta.value)
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSend()
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
    }
  }

  function handleSendClick() {
    onSend()
    // The button is disabled while Pat answers; keep focus in the chat box.
    textareaRef.current?.focus()
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }

  return (
    <div
      style={{
        flexShrink:    0,
        borderTop:     '2px solid var(--ink)',
        display:       'flex',
        gap:           '8px',
        padding:       '10px 12px',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom, 10px))',
        alignItems:    'flex-end',
        background:    'var(--paper)',
        ...style,
      }}
    >
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKey}
        placeholder="Ask about the area…"
        readOnly={loading}
        maxLength={500}
        aria-label="Chat message"
        className="chat-composer-textarea"
      />
      <button
        onClick={handleSendClick}
        disabled={!value.trim() || loading}
        aria-label="Send"
        className="chat-send-btn"
        style={{
          background: value.trim() && !loading ? 'var(--ink)' : 'var(--muted)',
          cursor:     value.trim() && !loading ? 'pointer'    : 'default',
        }}
      >
        <Send size={16} />
      </button>
    </div>
  )
}
