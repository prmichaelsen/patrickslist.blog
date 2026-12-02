import React, { useState, useRef, useEffect } from 'react'

interface Message {
  role: 'user' | 'assistant'
  text: string
}

/** Minimal markdown-ish renderer: converts **bold**, [link](url), and newlines. */
function renderText(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\n)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (linkMatch) {
      return (
        <a key={i} href={linkMatch[2]} style={{ color: 'var(--balance)' }}>
          {linkMatch[1]}
        </a>
      )
    }
    if (part === '\n') return <br key={i} />
    return part
  })
}

export function ChatBox() {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput]       = useState('')
  const [loading, setLoading]   = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [error, setError]       = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, loading])

  async function send() {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setError(null)
    setMessages(prev => [...prev, { role: 'user', text }])
    setLoading(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message:         text,
          session_id:      sessionId,
          is_first_message: messages.length === 0,
        }),
      })
      const data = await res.json() as {
        reply?: string
        error?: string
        session_id?: string
        rate_limited?: boolean
        capped?: boolean
        session_capped?: boolean
      }

      if (data.session_id) setSessionId(data.session_id)

      if (data.reply) {
        setMessages(prev => [...prev, { role: 'assistant', text: data.reply! }])
      } else if (data.error) {
        setError(data.error)
        // Restore user message on error so they can retry
        setMessages(prev => prev.slice(0, -1))
      }
    } catch {
      setError('Could not reach the chat. Check your connection and try again.')
      setMessages(prev => prev.slice(0, -1))
    } finally {
      setLoading(false)
    }
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  return (
    <section
      aria-label="Ask Patrick's list"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--line)',
        borderRadius: '12px',
        overflow: 'hidden',
        marginBottom: '24px',
      }}
    >
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid var(--line)',
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
      }}>
        <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--ink)' }}>
          Ask the list
        </span>
        <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
          — "cheap late-night food near Priest and University"
        </span>
      </div>

      {messages.length > 0 && (
        <div style={{
          maxHeight: '320px',
          overflowY: 'auto',
          padding: '12px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}>
          {messages.map((msg, i) => (
            <div
              key={i}
              style={{
                alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                background: msg.role === 'user' ? 'var(--balance)' : 'var(--bg)',
                color: msg.role === 'user' ? '#fff' : 'var(--ink)',
                borderRadius: msg.role === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                padding: '8px 12px',
                fontSize: '0.875rem',
                lineHeight: 1.5,
              }}
            >
              {msg.role === 'assistant' ? renderText(msg.text) : msg.text}
            </div>
          ))}
          {loading && (
            <div style={{
              alignSelf: 'flex-start',
              background: 'var(--bg)',
              borderRadius: '14px 14px 14px 2px',
              padding: '8px 12px',
              fontSize: '0.875rem',
              color: 'var(--muted)',
            }}>
              Thinking…
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      )}

      {error && (
        <div style={{
          padding: '8px 16px',
          fontSize: '0.8rem',
          color: 'var(--warn)',
          background: 'var(--bg)',
          borderTop: messages.length > 0 ? '1px solid var(--line)' : undefined,
        }}>
          {error}
        </div>
      )}

      <div style={{
        display: 'flex',
        gap: '8px',
        padding: '10px 12px',
        borderTop: messages.length > 0 || error ? '1px solid var(--line)' : undefined,
        alignItems: 'flex-end',
      }}>
        <textarea
          rows={1}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="Ask anything about the neighborhood…"
          disabled={loading}
          aria-label="Chat message"
          style={{
            flex: 1,
            resize: 'none',
            border: '1px solid var(--line)',
            borderRadius: '8px',
            padding: '8px 12px',
            fontSize: 'max(16px, 1rem)',
            background: 'var(--bg)',
            color: 'var(--ink)',
            lineHeight: 1.4,
            minHeight: '40px',
            maxHeight: '100px',
            overflowY: 'auto',
            outline: 'none',
          }}
          onFocus={e => (e.target.style.borderColor = 'var(--balance)')}
          onBlur={e => (e.target.style.borderColor = 'var(--line)')}
        />
        <button
          onClick={send}
          disabled={!input.trim() || loading}
          aria-label="Send"
          style={{
            height: '40px',
            width: '40px',
            flexShrink: 0,
            background: input.trim() && !loading ? 'var(--balance)' : 'var(--line)',
            border: 'none',
            borderRadius: '8px',
            cursor: input.trim() && !loading ? 'pointer' : 'default',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'background 0.15s',
            padding: 0,
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2 8L14 8M9 3L14 8L9 13" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>
    </section>
  )
}
