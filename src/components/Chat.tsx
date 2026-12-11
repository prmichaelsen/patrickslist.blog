// Floating "Ask Pat" button + desktop docked panel + rec-detail overlay.
// Self-contained: manages desktop panel state and rec-detail overlay.
// Requires <div id="modal-root" /> in the page (see __root.tsx).
//
// Desktop (>=1024px):
//   Default: docked right panel (380px default, resizable 320–640px),
//   always visible.
//   Collapsed: labeled pill at bottom-right.
//   Width and docked state persisted in localStorage.
//   Sets --pl-panel-w CSS variable so layout can account for the panel.
//   Drag handle on the left edge resizes the panel.
//
// Mobile (<1024px):
//   Round floating button NAVIGATES to /ask — a real page (100dvh flex
//   column, Cleanbook pattern). No overlay, no body scroll lock.
//   Button hides when already on /ask.
//   Rec detail on mobile is owned by /ask itself.

import React, {
  useState,
  useEffect,
  useRef,
} from 'react'
import { MessageCircle, ChevronRight, ChevronDown, X, Send, Beer, Music, Mountain } from 'lucide-react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { Modal } from './Modal'
import { sanitizeStoredMessage, buildHistoryForSend } from '~/utils/chat-history'
import type { Recommendation } from '~/utils/types'

// ── Constants ─────────────────────────────────────────────────────────────────

const DESKTOP_BP      = 1024
const LS_DESK_KEY     = 'askpat:desktop-docked'
const LS_PANEL_W_KEY  = 'askpat:panel-w'
const PANEL_MIN_W     = 320
const PANEL_MAX_W     = 640
const PANEL_DEFAULT_W = 380

// ── Helpers ───────────────────────────────────────────────────────────────────

function readDeskDocked(): boolean {
  try {
    const v = localStorage.getItem(LS_DESK_KEY)
    return v !== null ? v !== 'false' : true
  } catch {
    return true
  }
}

function saveDeskDocked(v: boolean) {
  try { localStorage.setItem(LS_DESK_KEY, String(v)) } catch { /* ignore */ }
}

function readPanelW(): number {
  try {
    const v = localStorage.getItem(LS_PANEL_W_KEY)
    if (v === null) return PANEL_DEFAULT_W
    const n = parseInt(v, 10)
    return isNaN(n) ? PANEL_DEFAULT_W
      : Math.max(PANEL_MIN_W, Math.min(PANEL_MAX_W, n))
  } catch {
    return PANEL_DEFAULT_W
  }
}

function savePanelW(w: number) {
  try { localStorage.setItem(LS_PANEL_W_KEY, String(w)) } catch { /* ignore */ }
}

function panelMaxW(): number {
  return Math.min(PANEL_MAX_W, Math.floor(window.innerWidth * 0.5))
}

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
    const msgs = raw ? (JSON.parse(raw) as Message[]) : []
    // Sanitize assistant messages that may have stored raw gateway JSON as text
    // (messages stored before commit ee917ca). sanitizeStoredMessage extracts
    // the "text" value from JSON-formatted bubbles so the user never sees raw JSON.
    return msgs.map(m => sanitizeStoredMessage(m) as Message)
  } catch {
    return []
  }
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
  try {
    localStorage.removeItem(STORAGE_MESSAGES)
    localStorage.removeItem(STORAGE_SESSION)
  } catch { /* ignore */ }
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

// ── Rec detail modal content ──────────────────────────────────────────────────

function RecDetailContent({
  data,
  onClose,
}: {
  data: OpenRecData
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
        height:         'var(--pl-header-h, 52px)',
        flexShrink:     0,
        borderBottom:   '1px solid var(--line)',
        gap:            '8px',
      }}>
        <span
          id="rec-detail-title"
          style={{
            fontWeight:   700,
            fontSize:     '1rem',
            color:        'var(--ink)',
            overflow:     'hidden',
            textOverflow: 'ellipsis',
            whiteSpace:   'nowrap',
          }}
        >
          {data.name}
        </span>
        <button
          onClick={onClose}
          aria-label="Close"
          style={{
            flexShrink:      0,
            width:           '44px',
            height:          '44px',
            display:         'flex',
            alignItems:      'center',
            justifyContent:  'center',
            background:      'none',
            border:          'none',
            cursor:          'pointer',
            color:           'var(--muted)',
            borderRadius:    '8px',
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
            {rec.body_md && rec.body_md.trim() && (
              <div style={{ marginBottom: '16px' }}>
                {rec.body_md.split(/\n\n+/).map(p => p.trim()).filter(Boolean).map((para, i) => (
                  <p key={i} style={{ margin: '0 0 10px', lineHeight: 1.65, color: 'var(--ink)', fontSize: '0.95rem' }}>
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
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }}>
                  <path d="M7 1C4.79 1 3 2.79 3 5c0 3.5 4 8 4 8s4-4.5 4-8c0-2.21-1.79-4-4-4z" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                  <circle cx="7" cy="5" r="1.2" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                </svg>
                {rec.address}
              </div>
            )}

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

// ── Chat content ──────────────────────────────────────────────────────────────

const WELCOME_TEXT =
  "Hi, I'm Pat. I can provide you local recommendations for Tempe, " +
  "just tell me what you like to do or ask for specific recommendations " +
  "and I'll help point you in the right direction!"

const EXAMPLE_BADGES: { label: string; Icon: React.ComponentType<{ size: number }> }[] = [
  { label: 'Craft beers', Icon: Beer },
  { label: 'Music venues', Icon: Music },
  { label: 'Outdoors', Icon: Mountain },
]

function ChatContent({
  messages,
  loading,
  error,
  input,
  onInputChange,
  onSend,
  onBadgeTap,
  onNewChat,
  onClose,
  onRecClick,
  isDesktopPanel,
}: {
  messages: Message[]
  loading: boolean
  error: string | null
  input: string
  onInputChange: (val: string) => void
  onSend: () => void
  onBadgeTap: (text: string) => void
  onNewChat: () => void
  onClose: () => void
  onRecClick: (slug: string, name: string) => void
  /** True when rendered as the desktop right panel (changes collapse icon). */
  isDesktopPanel?: boolean
}) {
  const bottomRef   = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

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
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'
      }
    }
  }

  return (
    <>
      {/* Header */}
      <div style={{
        display:        'flex',
        alignItems:     'center',
        padding:        '0 8px 0 16px',
        height:         'var(--pl-header-h, 52px)',
        flexShrink:     0,
        borderBottom:   '1px solid var(--line)',
        gap:            '8px',
      }}>
        <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink)', flex: 1 }}>
          Ask Pat
        </span>
        {messages.length > 0 && (
          <button
            onClick={onNewChat}
            style={{
              padding:      '4px 10px',
              fontSize:     '0.75rem',
              color:        'var(--muted)',
              background:   'none',
              border:       '1px solid var(--line)',
              borderRadius: '6px',
              cursor:       'pointer',
            }}
          >
            New chat
          </button>
        )}
        <button
          onClick={onClose}
          aria-label="Collapse chat"
          style={{
            width:           '44px',
            height:          '44px',
            display:         'flex',
            alignItems:      'center',
            justifyContent:  'center',
            background:      'none',
            border:          'none',
            cursor:          'pointer',
            color:           'var(--muted)',
            flexShrink:      0,
          }}
        >
          {isDesktopPanel ? <ChevronRight size={22} /> : <ChevronDown size={22} />}
        </button>
      </div>

      {/* Messages — scrollable, overscroll-behavior contain prevents scroll
          leaking to the page on iOS */}
      <div
        style={{
          flex:                     1,
          overflowY:                'auto',
          minHeight:                0,
          padding:                  '16px',
          display:                  'flex',
          flexDirection:            'column',
          gap:                      '10px',
          WebkitOverflowScrolling:  'touch',
          overscrollBehavior:       'contain',
        }}
      >
        {messages.length === 0 && !loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
            {/* Welcome bubble — static, not persisted */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
              <div style={{
                maxWidth:     '85%',
                background:   'var(--surface)',
                color:        'var(--ink)',
                borderRadius: '14px 14px 14px 2px',
                padding:      '8px 12px',
                fontSize:     '0.9rem',
                lineHeight:   1.5,
                border:       '1px solid var(--line)',
              }}>
                {WELCOME_TEXT}
              </div>
            </div>
            {/* Example badges — tap sends immediately */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', paddingLeft: '2px' }}>
              {EXAMPLE_BADGES.map(({ label, Icon }) => (
                <button
                  key={label}
                  onClick={() => onBadgeTap(label)}
                  style={{
                    display:      'flex',
                    alignItems:   'center',
                    gap:          '6px',
                    padding:      '0 14px',
                    height:       '40px',
                    borderRadius: '99px',
                    border:       '1px solid var(--balance)',
                    background:   'transparent',
                    color:        'var(--balance)',
                    fontSize:     '0.85rem',
                    fontWeight:   500,
                    cursor:       'pointer',
                    whiteSpace:   'nowrap',
                  }}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{
              maxWidth:     '85%',
              background:   msg.role === 'user' ? 'var(--balance)' : 'var(--surface)',
              color:        msg.role === 'user' ? '#fff' : 'var(--ink)',
              borderRadius: msg.role === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
              padding:      '8px 12px',
              fontSize:     '0.9rem',
              lineHeight:   1.5,
              border:       msg.role === 'assistant' ? '1px solid var(--line)' : 'none',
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
                      padding:      '4px 12px',
                      borderRadius: '99px',
                      border:       '1px solid var(--balance)',
                      background:   'transparent',
                      color:        'var(--balance)',
                      fontSize:     '0.78rem',
                      fontWeight:   500,
                      cursor:       'pointer',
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
            alignSelf:    'flex-start',
            background:   'var(--surface)',
            border:       '1px solid var(--line)',
            borderRadius: '14px 14px 14px 2px',
            padding:      '8px 12px',
            fontSize:     '0.9rem',
            color:        'var(--muted)',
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

      {/* Composer — flex-none, pinned at the bottom */}
      <div
        style={{
          flexShrink:  0,
          borderTop:   '1px solid var(--line)',
          display:     'flex',
          gap:         '8px',
          padding:     '10px 12px',
          alignItems:  'flex-end',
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
            flex:        1,
            resize:      'none',
            border:      '1px solid var(--line)',
            borderRadius:'8px',
            padding:     '8px 12px',
            fontSize:    '16px',
            background:  'var(--surface)',
            color:       'var(--ink)',
            lineHeight:  1.4,
            minHeight:   '40px',
            maxHeight:   '120px',
            overflowY:   'auto',
            outline:     'none',
            fontFamily:  'inherit',
          }}
          onFocus={e => (e.target.style.borderColor = 'var(--balance)')}
          onBlur={e  => (e.target.style.borderColor = 'var(--line)')}
        />
        <button
          onClick={() => {
            onSend()
            if (textareaRef.current) textareaRef.current.style.height = 'auto'
          }}
          disabled={!input.trim() || loading}
          aria-label="Send"
          style={{
            height:          '40px',
            width:           '40px',
            flexShrink:      0,
            background:      input.trim() && !loading ? 'var(--balance)' : 'var(--line)',
            border:          'none',
            borderRadius:    '8px',
            cursor:          input.trim() && !loading ? 'pointer' : 'default',
            display:         'flex',
            alignItems:      'center',
            justifyContent:  'center',
            color:           '#fff',
            transition:      'background 0.15s',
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
  const navigate     = useNavigate()
  const routerState  = useRouterState()
  const isOnAskPage  = routerState.location.pathname === '/ask'

  // Desktop panel state (hydrated from localStorage after mount)
  const [isDesktop, setIsDesktop]   = useState(false)
  const [deskDocked, setDeskDocked] = useState(true)
  const [panelW, setPanelW]         = useState(PANEL_DEFAULT_W)

  // Desktop-only rec detail overlay
  const [openRecData, setOpenRecData] = useState<OpenRecData | null>(null)

  // Drag handle state
  const dragRef     = useRef<{ startX: number; startW: number; lastW: number } | null>(null)
  const [isDragging, setIsDragging]  = useState(false)
  const [gripHover,  setGripHover]   = useState(false)

  // Shared chat state
  const [messages,  setMessages]  = useState<Message[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [input,     setInput]     = useState('')
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState<string | null>(null)

  // Hydrate after mount (localStorage + viewport width are unavailable on server).
  // The mount-only [] effect is the correct SSR-safe pattern for client-only state.
  useEffect(() => {
    setMessages(loadMessages())   // eslint-disable-line react-hooks/set-state-in-effect
    setSessionId(loadSession())   // eslint-disable-line react-hooks/set-state-in-effect
    setIsDesktop(window.innerWidth >= DESKTOP_BP) // eslint-disable-line react-hooks/set-state-in-effect
    setDeskDocked(readDeskDocked()) // eslint-disable-line react-hooks/set-state-in-effect
    setPanelW(readPanelW())         // eslint-disable-line react-hooks/set-state-in-effect

    function checkWidth() {
      setIsDesktop(window.innerWidth >= DESKTOP_BP)
      // Clamp panel width to current viewport constraints on resize
      const max = panelMaxW()
      setPanelW(prev => Math.max(PANEL_MIN_W, Math.min(max, prev)))
    }
    window.addEventListener('resize', checkWidth)
    return () => window.removeEventListener('resize', checkWidth)
  }, [])

  // Persist messages on change (skip the initial empty hydration write)
  useEffect(() => {
    if (messages.length > 0) saveMessages(messages)
  }, [messages])

  // Update CSS variable so the layout can pad right for the docked panel.
  // panelW is included so the content column reflows during keyboard resize too.
  useEffect(() => {
    const width = isDesktop && deskDocked ? `${panelW}px` : '0px'
    document.body.style.setProperty('--pl-panel-w', width)
    return () => { document.body.style.setProperty('--pl-panel-w', '0px') }
  }, [isDesktop, deskDocked, panelW])

  // Disable the page-root padding-right transition during drag so the content
  // column tracks the handle instantly.
  useEffect(() => {
    if (isDragging) {
      document.documentElement.style.setProperty('--pl-panel-transition-dur', '0s')
    } else {
      document.documentElement.style.removeProperty('--pl-panel-transition-dur')
    }
  }, [isDragging])

  // Browser history integration: back button closes desktop rec detail
  const openRecDataRef = useRef<OpenRecData | null>(null)
  useEffect(() => { openRecDataRef.current = openRecData }, [openRecData])

  useEffect(() => {
    function onPop() {
      if (openRecDataRef.current) { setOpenRecData(null) }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // ── Drag handle handlers ───────────────────────────────────────────────────

  function onDragPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { startX: e.clientX, startW: panelW, lastW: panelW }
    setIsDragging(true)
    // Disable text selection for the duration of the drag
    ;(document.documentElement.style as CSSStyleDeclaration & Record<string, string>)
      .webkitUserSelect = 'none'
    document.documentElement.style.userSelect = 'none'
  }

  function onDragPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return
    // Dragging left grows the panel (handle moves leftward → panel wider)
    const delta = dragRef.current.startX - e.clientX
    const max   = panelMaxW()
    const newW  = Math.max(PANEL_MIN_W, Math.min(max, dragRef.current.startW + delta))
    dragRef.current.lastW = newW
    setPanelW(newW)
    // Update --pl-panel-w immediately (not waiting for useEffect) for smooth tracking
    document.body.style.setProperty('--pl-panel-w', `${newW}px`)
  }

  function onDragPointerUp() {
    if (!dragRef.current) return
    savePanelW(dragRef.current.lastW)
    dragRef.current = null
    setIsDragging(false)
    ;(document.documentElement.style as CSSStyleDeclaration & Record<string, string>)
      .webkitUserSelect = ''
    document.documentElement.style.userSelect = ''
  }

  function onDragDoubleClick() {
    const newW = PANEL_DEFAULT_W
    setPanelW(newW)
    savePanelW(newW)
    document.body.style.setProperty('--pl-panel-w', `${newW}px`)
  }

  function onDragKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step = 16
    const max  = panelMaxW()
    let newW: number | null = null
    // ArrowRight = increase value = wider panel (separator moves left)
    // ArrowLeft  = decrease value = narrower panel
    // Home = max width; End = min width
    if      (e.key === 'ArrowRight') { e.preventDefault(); newW = Math.min(max,       panelW + step) }
    else if (e.key === 'ArrowLeft')  { e.preventDefault(); newW = Math.max(PANEL_MIN_W, panelW - step) }
    else if (e.key === 'Home')       { e.preventDefault(); newW = max }
    else if (e.key === 'End')        { e.preventDefault(); newW = PANEL_MIN_W }
    if (newW !== null) {
      setPanelW(newW)
      savePanelW(newW)
      document.body.style.setProperty('--pl-panel-w', `${newW}px`)
    }
  }

  // ── Chat handlers ──────────────────────────────────────────────────────────

  function handleMobileOpenChat() {
    void navigate({ to: '/ask' })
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

  function handleDeskCollapse() {
    setDeskDocked(false)
    saveDeskDocked(false)
  }

  function handleDeskExpand() {
    setDeskDocked(true)
    saveDeskDocked(true)
  }

  async function send(override?: string) {
    const text = override ?? input.trim()
    if (!text || loading) return
    if (!override) setInput('')
    setError(null)

    const newUserMsg: Message = { role: 'user', text }
    const nextMessages = [...messages, newUserMsg]
    setMessages(nextMessages)
    saveMessages(nextMessages)
    setLoading(true)

    try {
      // Build prior conversation turns so the model can answer follow-up
      // questions ("can you repeat that?", "which of those is closest?", etc.).
      // Uses the messages state before the new user message was appended.
      const history = buildHistoryForSend(messages)

      const res = await fetch('/api/chat', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message:          text,
          session_id:       sessionId,
          is_first_message: messages.length === 0,
          history,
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
        const aiMsg: Message = { role: 'assistant', text: data.reply, refs: data.refs ?? [] }
        const withReply = [...nextMessages, aiMsg]
        setMessages(withReply)
        saveMessages(withReply)
      } else if (data.error) {
        setError(data.error)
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

  // Shared ChatContent props
  const chatContentProps = {
    messages,
    loading,
    error,
    input,
    onInputChange: setInput,
    onSend:        () => send(),
    onBadgeTap:    (text: string) => send(text),
    onNewChat:     handleNewChat,
    onRecClick:    handleOpenRec,
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <>
      {isDesktop ? (
        // ── Desktop layout ──────────────────────────────────────────────────
        deskDocked ? (
          // Docked right panel — starts at top:0, shares header row with the
          // site header. The page-root has paddingRight = panelW so the
          // site header is narrowed to exactly (viewport - panelW), and
          // their bottom borders meet flush at y = --pl-header-h.
          <div
            id="pl-chat-panel"
            style={{
              position:      'fixed',
              top:           0,
              right:         0,
              width:         `${panelW}px`,
              height:        '100dvh',
              background:    'var(--surface)',
              display:       'flex',
              flexDirection: 'column',
              zIndex:        500,
            }}
          >
            {/* ── Drag handle ─────────────────────────────────────────────
                8px hit area on the left edge. Visible 1px line + grip dots
                on hover. Keyboard: Left/Right step 16px, Home/End. */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize chat panel"
              aria-valuenow={panelW}
              aria-valuemin={PANEL_MIN_W}
              aria-valuemax={PANEL_MAX_W}
              tabIndex={0}
              style={{
                position:    'absolute',
                left:        0,
                top:         0,
                bottom:      0,
                width:       '8px',
                cursor:      'col-resize',
                zIndex:      1,
                touchAction: 'none',
                outline:     'none',
              }}
              onPointerDown={onDragPointerDown}
              onPointerMove={onDragPointerMove}
              onPointerUp={onDragPointerUp}
              onPointerCancel={onDragPointerUp}
              onDoubleClick={onDragDoubleClick}
              onKeyDown={onDragKeyDown}
              onMouseEnter={() => setGripHover(true)}
              onMouseLeave={() => setGripHover(false)}
            >
              {/* Visible 1px line at the panel's left edge */}
              <div style={{
                position:   'absolute',
                left:       0,
                top:        0,
                bottom:     0,
                width:      '1px',
                background: isDragging || gripHover ? 'var(--balance)' : 'var(--line)',
                transition: 'background 0.15s',
              }} />

              {/* Grip dots — appear on hover or while dragging */}
              {(gripHover || isDragging) && (
                <div style={{
                  position:       'absolute',
                  left:           '50%',
                  top:            '50%',
                  transform:      'translate(-50%, -50%)',
                  display:        'flex',
                  flexDirection:  'column',
                  gap:            '3px',
                  pointerEvents:  'none',
                }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} style={{
                      width:        '4px',
                      height:       '4px',
                      borderRadius: '50%',
                      background:   isDragging ? 'var(--balance)' : 'var(--muted)',
                    }} />
                  ))}
                </div>
              )}

              {/* Focus ring for keyboard users */}
              <style>{`
                [role="separator"]:focus-visible {
                  outline: 2px solid var(--balance);
                  outline-offset: -2px;
                }
              `}</style>
            </div>

            {/* Panel content — padded left so it clears the drag handle */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingLeft: '8px', minHeight: 0 }}>
              <ChatContent
                {...chatContentProps}
                onClose={handleDeskCollapse}
                isDesktopPanel={true}
              />
            </div>
          </div>
        ) : (
          // Collapsed: labeled pill at bottom-right
          <button
            onClick={handleDeskExpand}
            aria-label="Open Ask Pat chat"
            style={{
              position:     'fixed',
              bottom:       'max(24px, calc(env(safe-area-inset-bottom, 0px) + 16px))',
              right:        '24px',
              height:       '56px',
              paddingLeft:  '16px',
              paddingRight: '20px',
              borderRadius: '99px',
              background:   'var(--balance)',
              border:       'none',
              cursor:       'pointer',
              display:      'flex',
              alignItems:   'center',
              gap:          '8px',
              zIndex:       999,
              boxShadow:    '0 2px 12px rgba(0,0,0,0.18)',
              color:        '#fff',
              fontSize:     '0.9rem',
              fontWeight:   600,
            }}
          >
            <MessageCircle size={20} />
            Ask Pat
          </button>
        )
      ) : (
        // ── Mobile layout ───────────────────────────────────────────────────
        // Floating button navigates to /ask — a real page (Cleanbook pattern).
        // Button hidden when already on /ask.
        !isOnAskPage && (
          <button
            onClick={handleMobileOpenChat}
            aria-label="Ask Pat"
            style={{
              position:      'fixed',
              bottom:        'max(24px, calc(env(safe-area-inset-bottom, 0px) + 16px))',
              right:         '24px',
              width:         '56px',
              height:        '56px',
              borderRadius:  '50%',
              background:    'var(--balance)',
              border:        'none',
              cursor:        'pointer',
              display:       'flex',
              alignItems:    'center',
              justifyContent:'center',
              zIndex:        999,
              boxShadow:     '0 2px 12px rgba(0,0,0,0.18)',
              color:         '#fff',
            }}
          >
            <MessageCircle size={24} />
          </button>
        )
      )}

      {/* Rec detail overlay — desktop only. Mobile rec detail is owned by /ask. */}
      {isDesktop && openRecData && (
        <Modal label={openRecData.name} onClose={handleCloseRec} zIndex={1001}>
          <RecDetailContent data={openRecData} onClose={handleCloseRec} />
        </Modal>
      )}
    </>
  )
}
