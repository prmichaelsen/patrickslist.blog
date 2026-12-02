// Floating "Ask Pat" button + full-screen chat overlay + rec-detail overlay.
// Self-contained: manages all chat and overlay state internally.
// Requires <div id="modal-root" /> in the page (see __root.tsx).

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useReducer,
} from 'react'
import { MessageCircle, ChevronDown, X, Send } from 'lucide-react'
import { Modal } from './Modal'
import type { Recommendation } from '~/utils/types'

// ── Types ────────────────────────────────────────────────────────────────────

interface RecRef {
  slug: string
  name: string
}

interface Message {
  role: 'user' | 'assistant'
  text: string
  refs?: RecRef[]
}

interface OpenRecData {
  slug: string
  name: string
  rec: Recommendation | null
  loading: boolean
  error: boolean
}

// ── Storage ──────────────────────────────────────────────────────────────────

const STORAGE_MESSAGES = 'pl_messages_v2'
const STORAGE_SESSION  = 'pl_session_v2'

function loadMessages(): Message[] {
  try {
    const raw = localStorage.getItem(STORAGE_MESSAGES)
    return raw ? (JSON.parse(raw) as Message[]) : []
  } catch {
    return []
  }
}

function saveMessages(msgs: Message[]) {
  try {
    localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(msgs))
  } catch {}
}

function loadSession(): string | null {
  try {
    return localStorage.getItem(STORAGE_SESSION)
  } catch {
    return null
  }
}

function saveSession(id: string) {
  try {
    localStorage.setItem(STORAGE_SESSION, id)
  } catch {}
}

function clearStorage() {
  try {
    localStorage.removeItem(STORAGE_MESSAGES)
    localStorage.removeItem(STORAGE_SESSION)
  } catch {}
}

// ── Text rendering with inline rec links ─────────────────────────────────────

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Render plain markdown-ish spans: **bold**, line breaks. */
function renderSpans(text: string, keyOff = 0): React.ReactNode[] {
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
function renderTextWithRefs(
  text: string,
  refs: RecRef[] | undefined,
  onRecClick: (slug: string, name: string) => void,
): React.ReactNode[] {
  if (!refs || refs.length === 0) return renderSpans(text)

  const sorted = [...refs].sort((a, b) => b.name.length - a.name.length)
  const pattern = sorted.map(r => escapeRe(r.name)).join('|')
  const regex = new RegExp(`(${pattern})`)
  const parts = text.split(regex)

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
            color: 'var(--balance)',
            textDecoration: 'underline',
            background: 'none',
            border: 'none',
            padding: 0,
            font: 'inherit',
            cursor: 'pointer',
            display: 'inline',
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

// ── Rec detail modal content ──────────────────────────────────────────────────

function RecDetailContent({
  data,
  onClose,
}: {
  data: OpenRecData
  onClose: () => void
}) {
  const rec = data.rec

  // "Open in Google Maps" link
  const mapsQuery = rec?.address
    ? encodeURIComponent(`${data.name}, ${rec.address}`)
    : encodeURIComponent(`${data.name} Tempe AZ`)
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`

  return (
    <>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        height: '52px',
        flexShrink: 0,
        borderBottom: '1px solid var(--line)',
        gap: '8px',
      }}>
        <span
          id="rec-detail-title"
          style={{
            fontWeight: 700,
            fontSize: '1rem',
            color: 'var(--ink)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {data.name}
        </span>
        <button
          onClick={onClose}
          aria-label="Close"
          style={{
            flexShrink: 0,
            width: '44px',
            height: '44px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--muted)',
            borderRadius: '8px',
          }}
        >
          <X size={20} />
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 16px' }}>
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
            {/* Description */}
            {rec.body_md && rec.body_md.trim() && (
              <div style={{ marginBottom: '16px' }}>
                {rec.body_md.split(/\n\n+/).map(p => p.trim()).filter(Boolean).map((para, i) => (
                  <p key={i} style={{ margin: '0 0 10px', lineHeight: 1.65, color: 'var(--ink)', fontSize: '0.95rem' }}>
                    {para}
                  </p>
                ))}
              </div>
            )}

            {/* Address */}
            {rec.address && (
              <div style={{
                display: 'flex',
                gap: '6px',
                alignItems: 'flex-start',
                marginBottom: '12px',
                fontSize: '0.875rem',
                color: 'var(--muted)',
              }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }}>
                  <path d="M7 1C4.79 1 3 2.79 3 5c0 3.5 4 8 4 8s4-4.5 4-8c0-2.21-1.79-4-4-4z" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                  <circle cx="7" cy="5" r="1.2" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                </svg>
                {rec.address}
              </div>
            )}

            {/* Open in Maps */}
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--balance)', fontSize: '0.875rem' }}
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
            style={{ color: 'var(--balance)', fontSize: '0.875rem' }}
          >
            Open in Google Maps
          </a>
        )}
      </div>
    </>
  )
}

// ── Chat modal content ────────────────────────────────────────────────────────

function ChatContent({
  messages,
  loading,
  error,
  input,
  onInputChange,
  onSend,
  onNewChat,
  onClose,
  onRecClick,
}: {
  messages: Message[]
  loading: boolean
  error: string | null
  input: string
  onInputChange: (val: string) => void
  onSend: () => void
  onNewChat: () => void
  onClose: () => void
  onRecClick: (slug: string, name: string) => void
}) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  // Auto-grow textarea
  function handleInput(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const ta = e.target
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`
    onInputChange(ta.value)
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSend()
      // Reset textarea height
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'
      }
    }
  }

  // Keep composer above iOS keyboard via visualViewport
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    function update() {
      const bottom = window.innerHeight - vv!.height - vv!.offsetTop
      if (composerRef.current) {
        composerRef.current.style.paddingBottom = `${Math.max(0, bottom)}px`
      }
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  return (
    <>
      {/* Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        padding: '0 8px 0 16px',
        height: '52px',
        flexShrink: 0,
        borderBottom: '1px solid var(--line)',
        gap: '8px',
      }}>
        <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink)', flex: 1 }}>
          Ask Pat
        </span>
        {messages.length > 0 && (
          <button
            onClick={onNewChat}
            style={{
              padding: '4px 10px',
              fontSize: '0.75rem',
              color: 'var(--muted)',
              background: 'none',
              border: '1px solid var(--line)',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            New chat
          </button>
        )}
        <button
          onClick={onClose}
          aria-label="Collapse chat"
          style={{
            width: '44px',
            height: '44px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--muted)',
            flexShrink: 0,
          }}
        >
          <ChevronDown size={22} />
        </button>
      </div>

      {/* Messages */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        WebkitOverflowScrolling: 'touch',
      }}>
        {messages.length === 0 && !loading && (
          <p style={{ color: 'var(--muted)', fontSize: '0.9rem', textAlign: 'center', marginTop: '32px' }}>
            Ask anything about the neighborhood.
          </p>
        )}
        {messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{
              maxWidth: '85%',
              background: msg.role === 'user' ? 'var(--balance)' : 'var(--surface)',
              color: msg.role === 'user' ? '#fff' : 'var(--ink)',
              borderRadius: msg.role === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
              padding: '8px 12px',
              fontSize: '0.9rem',
              lineHeight: 1.5,
              border: msg.role === 'assistant' ? '1px solid var(--line)' : 'none',
            }}>
              {msg.role === 'assistant'
                ? renderTextWithRefs(msg.text, msg.refs, onRecClick)
                : msg.text}
            </div>
            {/* Ref chips below AI messages */}
            {msg.role === 'assistant' && msg.refs && msg.refs.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px', maxWidth: '85%' }}>
                {msg.refs.map(ref => (
                  <button
                    key={ref.slug}
                    onClick={() => onRecClick(ref.slug, ref.name)}
                    style={{
                      padding: '4px 12px',
                      borderRadius: '99px',
                      border: '1px solid var(--balance)',
                      background: 'transparent',
                      color: 'var(--balance)',
                      fontSize: '0.78rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                    }}
                  >
                    {ref.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div style={{
            alignSelf: 'flex-start',
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: '14px 14px 14px 2px',
            padding: '8px 12px',
            fontSize: '0.9rem',
            color: 'var(--muted)',
          }}>
            Thinking…
          </div>
        )}
        {error && (
          <p style={{ color: 'var(--warn)', fontSize: '0.8rem', alignSelf: 'flex-start' }}>
            {error}
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div
        ref={composerRef}
        style={{
          flexShrink: 0,
          borderTop: '1px solid var(--line)',
          display: 'flex',
          gap: '8px',
          padding: '10px 12px',
          alignItems: 'flex-end',
          paddingBottom: `max(10px, env(safe-area-inset-bottom, 10px))`,
        }}
      >
        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={handleInput}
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
            fontSize: '16px',
            background: 'var(--surface)',
            color: 'var(--ink)',
            lineHeight: 1.4,
            minHeight: '40px',
            maxHeight: '120px',
            overflowY: 'auto',
            outline: 'none',
            fontFamily: 'inherit',
          }}
          onFocus={e => (e.target.style.borderColor = 'var(--balance)')}
          onBlur={e => (e.target.style.borderColor = 'var(--line)')}
        />
        <button
          onClick={() => {
            onSend()
            if (textareaRef.current) textareaRef.current.style.height = 'auto'
          }}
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
            color: '#fff',
            transition: 'background 0.15s',
          }}
        >
          <Send size={16} />
        </button>
      </div>
    </>
  )
}

// ── Main Chat component ───────────────────────────────────────────────────────

export function Chat() {
  const [isChatOpen, setIsChatOpen]   = useState(false)
  const [openRecData, setOpenRecData] = useState<OpenRecData | null>(null)
  const [messages, setMessages]       = useState<Message[]>([])
  const [sessionId, setSessionId]     = useState<string | null>(null)
  const [input, setInput]             = useState('')
  const [loading, setLoading]         = useState(false)
  const [error, setError]             = useState<string | null>(null)

  // Load persisted conversation after hydration
  useEffect(() => {
    setMessages(loadMessages())
    setSessionId(loadSession())
  }, [])

  // Persist messages on change
  useEffect(() => {
    // Don't overwrite on initial empty load
    if (messages.length > 0) saveMessages(messages)
  }, [messages])

  // Scroll-lock body when any overlay is open
  useEffect(() => {
    document.body.style.overflow = isChatOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [isChatOpen])

  // Browser history integration: back button closes top overlay
  const isChatOpenRef  = useRef(false)
  const openRecDataRef = useRef<OpenRecData | null>(null)
  useEffect(() => { isChatOpenRef.current = isChatOpen }, [isChatOpen])
  useEffect(() => { openRecDataRef.current = openRecData }, [openRecData])

  useEffect(() => {
    function onPop() {
      if (openRecDataRef.current) {
        setOpenRecData(null)
      } else if (isChatOpenRef.current) {
        setIsChatOpen(false)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // ── Handlers ───────────────────────────────────────────────────────────────

  function handleOpenChat() {
    setIsChatOpen(true)
    history.pushState({ layer: 'chat' }, '')
  }

  function handleCloseChat() {
    if (openRecData) {
      // Close rec detail first, then chat stays open
      return
    }
    history.back() // triggers popstate → isChatOpen = false
  }

  async function handleOpenRec(slug: string, name: string) {
    setOpenRecData({ slug, name, rec: null, loading: true, error: false })
    history.pushState({ layer: 'rec', slug }, '')
    try {
      const res = await fetch(`/api/recommendations/${slug}`)
      if (!res.ok) throw new Error('not found')
      const rec = await res.json() as Recommendation
      setOpenRecData({ slug, name, rec, loading: false, error: false })
    } catch {
      setOpenRecData({ slug, name, rec: null, loading: false, error: true })
    }
  }

  function handleCloseRec() {
    history.back() // triggers popstate → openRecData = null
  }

  async function send() {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setError(null)

    const newUserMsg: Message = { role: 'user', text }
    const nextMessages = [...messages, newUserMsg]
    setMessages(nextMessages)
    saveMessages(nextMessages)
    setLoading(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message:          text,
          session_id:       sessionId,
          is_first_message: messages.length === 0,
        }),
      })
      const data = await res.json() as {
        reply?: string
        refs?: RecRef[]
        error?: string
        session_id?: string
        rate_limited?: boolean
        capped?: boolean
        session_capped?: boolean
        needs_turnstile?: boolean
      }

      if (data.session_id) {
        setSessionId(data.session_id)
        saveSession(data.session_id)
      }

      if (data.reply) {
        const aiMsg: Message = {
          role: 'assistant',
          text: data.reply,
          refs: data.refs ?? [],
        }
        const withReply = [...nextMessages, aiMsg]
        setMessages(withReply)
        saveMessages(withReply)
      } else if (data.error) {
        setError(data.error)
        // Roll back user message on hard error
        setMessages(messages)
        saveMessages(messages)
      }
    } catch {
      setError('Could not reach the chat. Check your connection and try again.')
      setMessages(messages)
      saveMessages(messages)
    } finally {
      setLoading(false)
    }
  }

  function handleNewChat() {
    clearStorage()
    setMessages([])
    setSessionId(null)
    setError(null)
    setInput('')
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <>
      {/* Floating button — hidden when chat is open */}
      {!isChatOpen && (
        <button
          onClick={handleOpenChat}
          aria-label="Ask Pat"
          style={{
            position: 'fixed',
            bottom: 'max(24px, calc(env(safe-area-inset-bottom, 0px) + 16px))',
            right: '24px',
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: 'var(--balance)',
            border: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 999,
            boxShadow: '0 2px 12px rgba(0,0,0,0.18)',
            color: '#fff',
          }}
        >
          <MessageCircle size={24} />
        </button>
      )}

      {/* Chat overlay */}
      {isChatOpen && (
        <Modal label="Ask Pat" onClose={handleCloseChat} zIndex={1000}>
          <ChatContent
            messages={messages}
            loading={loading}
            error={error}
            input={input}
            onInputChange={setInput}
            onSend={send}
            onNewChat={handleNewChat}
            onClose={handleCloseChat}
            onRecClick={handleOpenRec}
          />
        </Modal>
      )}

      {/* Rec detail overlay — stacked on top of chat */}
      {openRecData && (
        <Modal label={openRecData.name} onClose={handleCloseRec} zIndex={1001}>
          <RecDetailContent data={openRecData} onClose={handleCloseRec} />
        </Modal>
      )}
    </>
  )
}
