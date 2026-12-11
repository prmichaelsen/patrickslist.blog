// /ask — mobile chat page (Ask Pat)
//
// This is the PHONE chat screen. iOS keyboard handling works because:
//   - Root container is a normal block element: height 100dvh, flex column.
//   - Messages: flex 1, min-height 0, overflow-y auto — scrolls internally.
//   - Composer: flex none, padding-bottom env(safe-area-inset-bottom).
//   - NO position:fixed on the root. NO body scroll lock. NO visualViewport.
//   iOS resizes the layout viewport around the keyboard naturally; the flex
//   column shrinks, the composer stays at the bottom, messages scroll.
//
// Pattern taken from Cleanbook's proven
// /messages/$conversationId screen (flex flex-col h-[100dvh]).
//
// Desktop (>=1024px): this route still renders correctly but the site-level
// Chat component shows the docked panel instead, so desktop users won't
// normally land here. If they do, they get a functional full-screen chat.
//
// Rec detail: opening a rec chip shows a stacked Modal overlay. That modal
// has no text input so the keyboard is not involved — position:fixed is fine.

import React, { useState, useRef, useEffect } from 'react'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { ChevronDown, Send, Beer, Music, Mountain } from 'lucide-react'
import { Modal } from '~/components/Modal'
import { sanitizeStoredMessage, buildChatRequestBody } from '~/utils/chat-history'
import type { Recommendation } from '~/utils/types'

export const Route = createFileRoute('/ask')({
  head: () => ({ meta: [{ title: "Ask Pat — Patrick's List" }] }),
  component: AskPage,
})

// ── Welcome state ─────────────────────────────────────────────────────────────

const WELCOME_TEXT =
  "Hi, I'm Pat. I can provide you local recommendations for Tempe, " +
  "just tell me what you like to do or ask for specific recommendations " +
  "and I'll help point you in the right direction!"

const EXAMPLE_BADGES: { label: string; Icon: React.ComponentType<{ size: number }> }[] = [
  { label: 'Craft beers', Icon: Beer },
  { label: 'Music venues', Icon: Music },
  { label: 'Outdoors', Icon: Mountain },
]

// ── Types ─────────────────────────────────────────────────────────────────────

interface RecRef { slug: string; name: string }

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

// ── Storage ───────────────────────────────────────────────────────────────────

const STORAGE_MESSAGES = 'pl_messages_v2'
const STORAGE_SESSION  = 'pl_session_v2'

function loadMessages(): Message[] {
  try {
    const r = localStorage.getItem(STORAGE_MESSAGES)
    const msgs = r ? JSON.parse(r) as Message[] : []
    // Sanitize stored assistant messages that may carry raw gateway JSON as text
    // (messages stored before commit ee917ca). Mirrors Chat.tsx's loadMessages.
    return msgs.map(m => sanitizeStoredMessage(m) as Message)
  } catch { return [] }
}
function saveMessages(msgs: Message[]) {
  try { localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(msgs)) } catch { /* ignore */ }
}
function loadSession(): string | null {
  try { return localStorage.getItem(STORAGE_SESSION) } catch { return null }
}
function saveSession(id: string) {
  try { localStorage.setItem(STORAGE_SESSION, id) } catch { /* ignore */ }
}
function clearStorage() {
  try { localStorage.removeItem(STORAGE_MESSAGES); localStorage.removeItem(STORAGE_SESSION) } catch { /* ignore */ }
}

// ── Text rendering ────────────────────────────────────────────────────────────

function escapeRe(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }

function renderSpans(text: string, keyOff = 0): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\n)/g).map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={keyOff + i}>{p.slice(2, -2)}</strong>
    if (p === '\n') return <br key={keyOff + i} />
    return p || null
  })
}

function renderTextWithRefs(
  text: string,
  refs: RecRef[] | undefined,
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
        <button key={`ref-${i}`} onClick={() => onRecClick(ref.slug, ref.name)}
          style={{ color: 'var(--balance)', textDecoration: 'underline', background: 'none',
            border: 'none', padding: 0, font: 'inherit', cursor: 'pointer', display: 'inline' }}
          aria-label={`Open ${ref.name} details`}
        >{part}</button>,
      )
    } else {
      nodes.push(...renderSpans(part, i * 1000))
    }
  })
  return nodes
}

// ── Rec detail content ────────────────────────────────────────────────────────

function RecDetailContent({ data, onClose }: { data: OpenRecData; onClose: () => void }) {
  const rec = data.rec
  const mapsQuery = rec?.address
    ? encodeURIComponent(`${data.name}, ${rec.address}`)
    : encodeURIComponent(`${data.name} Tempe AZ`)
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px', height: 'var(--pl-header-h, 56px)', flexShrink: 0,
        borderBottom: '2px solid var(--ink)', gap: '8px' }}>
        <span id="rec-detail-title" style={{
          fontFamily: 'var(--font-display)', fontSize: '20px', color: 'var(--ink)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1,
        }}>{data.name}</span>
        <button onClick={onClose} aria-label="Close" style={{ flexShrink: 0, width: '44px',
          height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink)' }}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M15 5L5 15M5 5l10 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          </svg>
        </button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 16px' }}>
        {data.loading && <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>Loading…</p>}
        {data.error && <p style={{ color: 'var(--warn)', fontSize: '0.9rem' }}>Could not load place details.</p>}
        {rec && !data.loading && (
          <>
            {rec.body_md && rec.body_md.trim() && (
              <div style={{ marginBottom: '16px' }}>
                {rec.body_md.split(/\n\n+/).map(p => p.trim()).filter(Boolean).map((para, i) => (
                  <p key={i} style={{ margin: '0 0 10px', lineHeight: 1.65, color: 'var(--ink)', fontSize: '0.95rem' }}>{para}</p>
                ))}
              </div>
            )}
            {rec.address && (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-start', marginBottom: '12px',
                fontSize: '0.875rem', color: 'var(--muted)' }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }}>
                  <path d="M7 1C4.79 1 3 2.79 3 5c0 3.5 4 8 4 8s4-4.5 4-8c0-2.21-1.79-4-4-4z" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                  <circle cx="7" cy="5" r="1.2" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                </svg>
                {rec.address}
              </div>
            )}
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
              style={{ color: 'var(--balance)', fontSize: '0.875rem' }}>Open in Google Maps</a>
          </>
        )}
        {!rec && !data.loading && !data.error && (
          <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
            style={{ color: 'var(--balance)', fontSize: '0.875rem' }}>Open in Google Maps</a>
        )}
      </div>
    </>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

function AskPage() {
  const navigate = useNavigate()
  const router   = useRouter()

  // Chat state — shared with main Chat.tsx via localStorage
  const [messages,  setMessages]  = useState<Message[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [input,     setInput]     = useState('')
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState<string | null>(null)

  // Rec detail overlay state
  const [openRecData, setOpenRecData] = useState<OpenRecData | null>(null)

  // Scroll-to-bottom ref
  const bottomRef    = useRef<HTMLDivElement>(null)
  const textareaRef  = useRef<HTMLTextAreaElement>(null)

  // Hydrate from localStorage after mount (localStorage unavailable on server).
  // Mount-only [] effect is the correct SSR-safe pattern for client-only state.
  useEffect(() => {
    setMessages(loadMessages())   // eslint-disable-line react-hooks/set-state-in-effect
    setSessionId(loadSession())   // eslint-disable-line react-hooks/set-state-in-effect
  }, [])

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  // Persist messages on change
  useEffect(() => {
    if (messages.length > 0) saveMessages(messages)
  }, [messages])

  // Browser back button: close rec detail first if open
  const openRecDataRef = useRef<OpenRecData | null>(null)
  useEffect(() => { openRecDataRef.current = openRecData }, [openRecData])
  useEffect(() => {
    function onPop() {
      if (openRecDataRef.current) { setOpenRecData(null) }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // ── Handlers ──────────────────────────────────────────────────────────────

  function handleClose() {
    // Go back if there's history, otherwise navigate home
    if (router.history.length > 1) {
      router.history.back()
    } else {
      void navigate({ to: '/' })
    }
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

  function handleCloseRec() { history.back() }

  async function send(override?: string) {
    const text = override ?? input.trim()
    if (!text || loading) return
    if (!override) {
      setInput('')
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
    }
    setError(null)

    const newUserMsg: Message = { role: 'user', text }
    const nextMessages = [...messages, newUserMsg]
    setMessages(nextMessages)
    saveMessages(nextMessages)
    setLoading(true)

    try {
      const res = await fetch('/api/chat', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildChatRequestBody({ text, messages, sessionId })),
      })
      const data = await res.json() as {
        reply?: string; refs?: RecRef[]; error?: string
        session_id?: string; rate_limited?: boolean; capped?: boolean
        session_capped?: boolean; needs_turnstile?: boolean
      }
      if (data.session_id) { setSessionId(data.session_id); saveSession(data.session_id) }
      if (data.reply) {
        const aiMsg: Message = { role: 'assistant', text: data.reply, refs: data.refs ?? [] }
        const withReply = [...nextMessages, aiMsg]
        setMessages(withReply); saveMessages(withReply)
      } else if (data.error) {
        setError(data.error); setMessages(messages); saveMessages(messages)
      }
    } catch {
      setError('Could not reach the chat. Check your connection and try again.')
      setMessages(messages); saveMessages(messages)
    } finally {
      setLoading(false)
    }
  }

  function handleNewChat() {
    clearStorage(); setMessages([]); setSessionId(null); setError(null); setInput('')
  }

  function handleInput(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const ta = e.target
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`
    setInput(ta.value)
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send()
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  //
  // Root: height 100dvh, flex column — normal block flow.
  // iOS keyboard shrinks this box; composer stays at the bottom; messages scroll.
  // No position:fixed, no overflow:hidden on body, no visualViewport.

  return (
    <>
      {/* ── Ask page root — Cleanbook pattern ── */}
      <div
        id="ask-page-root"
        style={{
          height:        '100dvh',
          display:       'flex',
          flexDirection: 'column',
          background:    'var(--bg)',
          // No position:fixed. No overflow:hidden.
        }}
      >
        {/* Header — flex none */}
        <div style={{
          display:        'flex',
          alignItems:     'center',
          padding:        '0 8px 0 16px',
          height:         'var(--pl-header-h, 56px)',
          flexShrink:     0,
          borderBottom:   '2px solid var(--ink)',
          background:     'var(--paper)',
          gap:            '8px',
        }}>
          <span style={{
            fontFamily: 'var(--font-display)',
            fontSize:   '20px',
            color:      'var(--ink)',
            flex:       1,
            lineHeight: 1,
          }}>
            Ask Pat
          </span>
          {messages.length > 0 && (
            <button onClick={handleNewChat} style={{
              padding:    '4px 10px',
              fontFamily: 'var(--font-sans)',
              fontSize:   '11px',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color:      'var(--ink)',
              background: 'none',
              border:     '2px solid var(--ink)',
              borderRadius: 0,
              cursor:     'pointer',
            }}>
              New chat
            </button>
          )}
          <button onClick={handleClose} aria-label="Close chat" style={{ width: '44px', height: '44px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none',
            border: 'none', cursor: 'pointer', color: 'var(--ink)', flexShrink: 0 }}>
            <ChevronDown size={22} />
          </button>
        </div>

        {/* Messages — flex 1, min-height 0, overflow-y auto */}
        <div
          id="ask-messages"
          style={{
            flex:          1,
            minHeight:     0,
            overflowY:     'auto',
            padding:       '16px',
            display:       'flex',
            flexDirection: 'column',
            gap:           '10px',
          }}
        >
          {messages.length === 0 && !loading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
              {/* Welcome bubble — static, not persisted */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                <div className="chat-welcome-bubble">{WELCOME_TEXT}</div>
              </div>
              {/* Example badges — tap sends immediately */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingLeft: '2px' }}>
                {EXAMPLE_BADGES.map(({ label, Icon }) => (
                  <button key={label} onClick={() => void send(label)} className="chat-example-badge">
                    <Icon size={15} />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((msg, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column',
              alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
              <div className={msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}>
                {msg.role === 'assistant'
                  ? renderTextWithRefs(msg.text, msg.refs, handleOpenRec)
                  : msg.text}
              </div>
              {msg.role === 'assistant' && msg.refs && msg.refs.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px', maxWidth: '85%' }}>
                  {msg.refs.map(ref => (
                    <button key={ref.slug} onClick={() => handleOpenRec(ref.slug, ref.name)}
                      className="chat-ref-chip">
                      {ref.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {loading && <div className="chat-bubble-thinking">Thinking…</div>}
          {error && <p style={{ color: 'var(--warn)', fontSize: '0.8rem', alignSelf: 'flex-start' }}>{error}</p>}
          <div ref={bottomRef} />
        </div>

        {/* Composer — flex none, safe-area padding at bottom */}
        <div style={{ flexShrink: 0, borderTop: '2px solid var(--ink)', display: 'flex',
          gap: '8px', padding: '10px 12px',
          paddingBottom: 'max(10px, env(safe-area-inset-bottom, 10px))',
          alignItems: 'flex-end', background: 'var(--paper)' }}>
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={handleInput}
            onKeyDown={handleKey}
            placeholder="Ask anything about the neighborhood…"
            disabled={loading}
            aria-label="Chat message"
            className="chat-composer-textarea"
          />
          <button
            onClick={() => void send()}
            disabled={!input.trim() || loading}
            aria-label="Send"
            className="chat-send-btn"
            style={{
              background: input.trim() && !loading ? 'var(--ink)' : 'var(--muted)',
              cursor:     input.trim() && !loading ? 'pointer' : 'default',
            }}>
            <Send size={16} />
          </button>
        </div>
      </div>

      {/* Rec detail — stacked Modal, no keyboard involved */}
      {openRecData && (
        <Modal label={openRecData.name} onClose={handleCloseRec} zIndex={1001}>
          <RecDetailContent data={openRecData} onClose={handleCloseRec} />
        </Modal>
      )}
    </>
  )
}
