// Floating "Ask Pat" button + desktop docked panel + rec-detail overlay.
// Self-contained: manages desktop panel state and rec-detail overlay.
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

import React, { useState, useEffect, useRef } from 'react'
import { MessageCircle, ChevronRight, ChevronDown, Send } from 'lucide-react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { Modal } from './Modal'
import { RecDetailContent } from './RecDetail'
import { MessageList } from './MessageList'
import { Composer } from './Composer'
import { useChatState } from '~/lib/useChatState'
import { fetchRec } from '~/lib/chat-storage'
import type { OpenRecData } from '~/lib/chat-storage'

// ── Desktop panel constants ───────────────────────────────────────────────────

const DESKTOP_BP      = 1024
const LS_DESK_KEY     = 'askpat:desktop-docked'
const LS_PANEL_W_KEY  = 'askpat:panel-w'
const PANEL_MIN_W     = 320
const PANEL_MAX_W     = 640
const PANEL_DEFAULT_W = 380

function readDeskDocked(): boolean {
  try {
    const v = localStorage.getItem(LS_DESK_KEY)
    return v !== null ? v !== 'false' : true
  } catch { return true }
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
  } catch { return PANEL_DEFAULT_W }
}
function savePanelW(w: number) {
  try { localStorage.setItem(LS_PANEL_W_KEY, String(w)) } catch { /* ignore */ }
}
function panelMaxW(): number {
  return Math.min(PANEL_MAX_W, Math.floor(window.innerWidth * 0.5))
}

// ── ChatContent — header + messages + composer ────────────────────────────────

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
  messages:       ReturnType<typeof useChatState>['messages']
  loading:        boolean
  error:          string | null
  input:          string
  onInputChange:  (val: string) => void
  onSend:         () => void
  onBadgeTap:     (text: string) => void
  onNewChat:      () => void
  onClose:        () => void
  onRecClick:     (slug: string, name: string) => void
  isDesktopPanel?: boolean
}) {
  return (
    <>
      {/* Header */}
      <div style={{
        display:        'flex',
        alignItems:     'center',
        padding:        '0 8px 0 16px',
        height:         'var(--pl-header-h, 56px)',
        flexShrink:     0,
        borderBottom:   '2px solid var(--ink)',
        gap:            '8px',
      }}>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: '20px', color: 'var(--ink)', flex: 1, lineHeight: 1 }}>
          Ask Pat
        </span>
        {messages.length > 0 && (
          <button
            onClick={onNewChat}
            style={{
              padding: '4px 10px', fontFamily: 'var(--font-sans)', fontSize: '11px',
              textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink)',
              background: 'none', border: '2px solid var(--ink)', cursor: 'pointer', borderRadius: 0,
            }}
          >
            New chat
          </button>
        )}
        <button
          onClick={onClose}
          aria-label="Collapse chat"
          style={{
            width: '44px', height: '44px', display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: 'none', border: 'none',
            cursor: 'pointer', color: 'var(--ink)', flexShrink: 0,
          }}
        >
          {isDesktopPanel ? <ChevronRight size={22} /> : <ChevronDown size={22} />}
        </button>
      </div>

      <MessageList
        messages={messages}
        loading={loading}
        error={error}
        onBadgeTap={onBadgeTap}
        onRecClick={onRecClick}
      />

      <Composer value={input} loading={loading} onChange={onInputChange} onSend={onSend} />
    </>
  )
}

// ── Main Chat component ───────────────────────────────────────────────────────

export function Chat() {
  const navigate    = useNavigate()
  const routerState = useRouterState()
  const isOnAskPage = routerState.location.pathname === '/ask'

  // Chat state (messages, send, etc.)
  const { messages, input, setInput, loading, error, send, handleNewChat } = useChatState()

  // Desktop panel state
  const [isDesktop,  setIsDesktop]  = useState(false)
  const [deskDocked, setDeskDocked] = useState(true)
  const [panelW,     setPanelW]     = useState(PANEL_DEFAULT_W)

  // Desktop-only rec detail overlay
  const [openRecData, setOpenRecData] = useState<OpenRecData | null>(null)

  // Drag handle state
  const dragRef                     = useRef<{ startX: number; startW: number; lastW: number } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [gripHover,  setGripHover]  = useState(false)

  // Hydrate after mount (localStorage + viewport width are unavailable on server)
  useEffect(() => {
    setIsDesktop(window.innerWidth >= DESKTOP_BP) // eslint-disable-line react-hooks/set-state-in-effect
    setDeskDocked(readDeskDocked())               // eslint-disable-line react-hooks/set-state-in-effect
    setPanelW(readPanelW())                       // eslint-disable-line react-hooks/set-state-in-effect

    function checkWidth() {
      setIsDesktop(window.innerWidth >= DESKTOP_BP)
      const max = panelMaxW()
      setPanelW(prev => Math.max(PANEL_MIN_W, Math.min(max, prev)))
    }
    window.addEventListener('resize', checkWidth)
    return () => window.removeEventListener('resize', checkWidth)
  }, [])

  // Update CSS variable so the layout can pad right for the docked panel
  useEffect(() => {
    const width = isDesktop && deskDocked ? `${panelW}px` : '0px'
    document.body.style.setProperty('--pl-panel-w', width)
    return () => { document.body.style.setProperty('--pl-panel-w', '0px') }
  }, [isDesktop, deskDocked, panelW])

  // Disable panel transition during drag so content tracks the handle instantly
  useEffect(() => {
    if (isDragging) {
      document.documentElement.style.setProperty('--pl-panel-transition-dur', '0s')
    } else {
      document.documentElement.style.removeProperty('--pl-panel-transition-dur')
    }
  }, [isDragging])

  // Browser history: back button closes desktop rec detail
  const openRecDataRef = useRef<OpenRecData | null>(null)
  useEffect(() => { openRecDataRef.current = openRecData }, [openRecData])
  useEffect(() => {
    function onPop() { if (openRecDataRef.current) setOpenRecData(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // ── Drag handle handlers ───────────────────────────────────────────────────

  function onDragPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { startX: e.clientX, startW: panelW, lastW: panelW }
    setIsDragging(true)
    ;(document.documentElement.style as CSSStyleDeclaration & Record<string, string>).webkitUserSelect = 'none'
    document.documentElement.style.userSelect = 'none'
  }

  function onDragPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return
    const delta = dragRef.current.startX - e.clientX
    const max   = panelMaxW()
    const newW  = Math.max(PANEL_MIN_W, Math.min(max, dragRef.current.startW + delta))
    dragRef.current.lastW = newW
    setPanelW(newW)
    document.body.style.setProperty('--pl-panel-w', `${newW}px`)
  }

  function onDragPointerUp() {
    if (!dragRef.current) return
    savePanelW(dragRef.current.lastW)
    dragRef.current = null
    setIsDragging(false)
    ;(document.documentElement.style as CSSStyleDeclaration & Record<string, string>).webkitUserSelect = ''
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
    if      (e.key === 'ArrowRight') { e.preventDefault(); newW = Math.min(max,        panelW + step) }
    else if (e.key === 'ArrowLeft')  { e.preventDefault(); newW = Math.max(PANEL_MIN_W, panelW - step) }
    else if (e.key === 'Home')       { e.preventDefault(); newW = max }
    else if (e.key === 'End')        { e.preventDefault(); newW = PANEL_MIN_W }
    if (newW !== null) {
      setPanelW(newW)
      savePanelW(newW)
      document.body.style.setProperty('--pl-panel-w', `${newW}px`)
    }
  }

  // ── Chat event handlers ────────────────────────────────────────────────────

  async function handleOpenRec(slug: string, name: string) {
    setOpenRecData({ slug, name, rec: null, loading: true, error: false })
    history.pushState({ layer: 'rec', slug }, '')
    try {
      const rec = await fetchRec(slug)
      setOpenRecData({ slug, name, rec, loading: false, error: false })
    } catch {
      setOpenRecData({ slug, name, rec: null, loading: false, error: true })
    }
  }

  const chatContentProps = {
    messages,
    loading,
    error,
    input,
    onInputChange: setInput,
    onSend:        () => void send(),
    onBadgeTap:    (text: string) => void send(text),
    onNewChat:     handleNewChat,
    onRecClick:    handleOpenRec,
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <>
      {isDesktop ? (
        deskDocked ? (
          // Docked right panel
          <div
            id="pl-chat-panel"
            className="pl-chat-panel"
            style={{ position: 'fixed', top: 0, right: 0, width: `${panelW}px`, height: '100dvh', display: 'flex', flexDirection: 'column', zIndex: 500 }}
          >
            {/* Drag handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize chat panel"
              aria-valuenow={panelW}
              aria-valuemin={PANEL_MIN_W}
              aria-valuemax={PANEL_MAX_W}
              tabIndex={0}
              style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '8px', cursor: 'col-resize', zIndex: 1, touchAction: 'none', outline: 'none' }}
              onPointerDown={onDragPointerDown}
              onPointerMove={onDragPointerMove}
              onPointerUp={onDragPointerUp}
              onPointerCancel={onDragPointerUp}
              onDoubleClick={onDragDoubleClick}
              onKeyDown={onDragKeyDown}
              onMouseEnter={() => setGripHover(true)}
              onMouseLeave={() => setGripHover(false)}
            >
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '1px', background: isDragging || gripHover ? 'var(--balance)' : 'var(--line)', transition: 'background 0.15s' }} />
              {(gripHover || isDragging) && (
                <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', gap: '3px', pointerEvents: 'none' }}>
                  {[0, 1, 2].map(i => (
                    <div key={i} style={{ width: '4px', height: '4px', borderRadius: '50%', background: isDragging ? 'var(--balance)' : 'var(--muted)' }} />
                  ))}
                </div>
              )}
              <style>{`[role="separator"]:focus-visible { outline: 2px solid var(--balance); outline-offset: -2px; }`}</style>
            </div>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingLeft: '8px', minHeight: 0 }}>
              <ChatContent {...chatContentProps} onClose={() => { setDeskDocked(false); saveDeskDocked(false) }} isDesktopPanel={true} />
            </div>
          </div>
        ) : (
          // Collapsed pill
          <button
            onClick={() => { setDeskDocked(true); saveDeskDocked(true) }}
            aria-label="Open Ask Pat chat"
            className="ask-pat-pill"
          >
            <MessageCircle size={20} />
            Ask Pat
          </button>
        )
      ) : (
        // Mobile: floating button navigates to /ask
        !isOnAskPage && (
          <button
            onClick={() => void navigate({ to: '/ask' })}
            aria-label="Ask Pat"
            className="ask-pat-btn"
          >
            <MessageCircle size={24} />
            Ask Pat
          </button>
        )
      )}

      {/* Rec detail overlay — desktop only */}
      {isDesktop && openRecData && (
        <Modal label={openRecData.name} onClose={() => history.back()} zIndex={1001}>
          <RecDetailContent data={openRecData} onClose={() => history.back()} />
        </Modal>
      )}
    </>
  )
}
