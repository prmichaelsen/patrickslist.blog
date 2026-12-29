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
//   Nothing from this component renders on /ask.
//   Rec detail on mobile is owned by /ask itself.

import React, { useState, useEffect, useRef } from 'react'
import { MessageCircle, ChevronRight, ChevronDown } from 'lucide-react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { Modal } from './Modal'
import { RecDetailContent } from './RecDetail'
import { MessageList } from './MessageList'
import { Composer } from './Composer'
import { PanelResizeHandle } from './PanelResizeHandle'
import { focusComposer } from '~/lib/focus'
import { useChat } from '~/lib/chat-store'
import type { ChatState } from '~/lib/useChatState'
import { useRecOverlay } from '~/lib/useRecOverlay'
import { usePanelResize } from '~/lib/usePanelResize'

// ── Desktop panel constants ───────────────────────────────────────────────────

const DESKTOP_BP      = 1024
const LS_DESK_KEY     = 'askpat:desktop-docked'
function readDeskDocked(): boolean {
  try {
    const v = localStorage.getItem(LS_DESK_KEY)
    return v !== null ? v !== 'false' : true
  } catch { return true }
}
function saveDeskDocked(v: boolean) {
  try { localStorage.setItem(LS_DESK_KEY, String(v)) } catch { /* ignore */ }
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
  messages:       ChatState['messages']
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
            onClick={(e) => { focusComposer(e.currentTarget); onNewChat() }}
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
  const { messages, input, setInput, loading, error, send, handleNewChat } = useChat()

  // Desktop panel state
  const [isDesktop,  setIsDesktop]  = useState(false)
  const [deskDocked, setDeskDocked] = useState(true)
  const resize = usePanelResize()

  // Collapse and expand replace the pressed button: name what takes focus next.
  const focusNext = useRef<string | null>(null)
  useEffect(() => {
    if (!focusNext.current) return
    document.querySelector<HTMLElement>(focusNext.current)?.focus()
    focusNext.current = null
  }, [deskDocked])
  function setDocked(docked: boolean) {
    focusNext.current = docked ? '#pl-chat-panel textarea' : '.ask-pat-pill'
    setDeskDocked(docked)
    saveDeskDocked(docked)
  }
  const { panelW } = resize

  // Desktop-only rec detail overlay
  const { openRecData, handleOpenRec } = useRecOverlay()

  // Hydrate after mount (localStorage + viewport width are unavailable on server)
  useEffect(() => {
    setIsDesktop(window.innerWidth >= DESKTOP_BP) // eslint-disable-line react-hooks/set-state-in-effect
    setDeskDocked(readDeskDocked())               // eslint-disable-line react-hooks/set-state-in-effect

    function checkWidth() {
      setIsDesktop(window.innerWidth >= DESKTOP_BP)
    }
    window.addEventListener('resize', checkWidth)
    return () => window.removeEventListener('resize', checkWidth)
  }, [])

  // Update CSS variable so the layout can pad right for the docked panel
  useEffect(() => {
    const width = isDesktop && deskDocked && !isOnAskPage ? `${panelW}px` : '0px'
    document.body.style.setProperty('--pl-panel-w', width)
    return () => { document.body.style.setProperty('--pl-panel-w', '0px') }
  }, [isDesktop, deskDocked, isOnAskPage, panelW])

  // ── Chat event handlers ────────────────────────────────────────────────────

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

  // /ask is itself the chat view; a panel or button beside it would repeat it.
  if (isOnAskPage) return null

  return (
    <>
      {isDesktop ? (
        deskDocked ? (
          // Docked right panel
          <div
            id="pl-chat-panel"
            data-chat-root
            className="pl-chat-panel"
            style={{ position: 'fixed', top: 0, right: 0, width: `${panelW}px`, height: '100dvh', display: 'flex', flexDirection: 'column', zIndex: 500 }}
          >
            <PanelResizeHandle {...resize} />

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', paddingLeft: '8px', minHeight: 0 }}>
              <ChatContent {...chatContentProps} onClose={() => setDocked(false)} isDesktopPanel={true} />
            </div>
          </div>
        ) : (
          // Collapsed pill
          <button
            onClick={() => setDocked(true)}
            aria-label="Open Ask Pat chat"
            className="ask-pat-pill"
          >
            <MessageCircle size={20} />
            Ask Pat
          </button>
        )
      ) : (
        // Mobile: floating button navigates to /ask
        <button
          onClick={() => void navigate({ to: '/ask' })}
          aria-label="Ask Pat"
          className="ask-pat-btn"
        >
          <MessageCircle size={24} />
          Ask Pat
        </button>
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
