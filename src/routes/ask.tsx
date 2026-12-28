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
// Desktop (>=1024px): renders correctly but the site-level Chat component
// shows the docked panel instead, so desktop users won't normally land here.

import React from 'react'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { Modal } from '~/components/Modal'
import { RecDetailContent } from '~/components/RecDetail'
import { MessageList } from '~/components/MessageList'
import { Composer } from '~/components/Composer'
import { focusComposer, fromKeyboard } from '~/lib/focus'
import { useChatState } from '~/lib/useChatState'
import { useRecOverlay } from '~/lib/useRecOverlay'

export const Route = createFileRoute('/ask')({
  head: () => ({ meta: [{ title: "Ask Pat — Patrick's List" }] }),
  component: AskPage,
})

function AskPage() {
  const navigate = useNavigate()
  const router   = useRouter()

  const { messages, input, setInput, loading, error, send, handleNewChat } = useChatState()

  const { openRecData, handleOpenRec } = useRecOverlay()

  function handleClose() {
    if (router.history.length > 1) {
      router.history.back()
    } else {
      void navigate({ to: '/' })
    }
  }

  return (
    <>
      {/* ── Ask page root — Cleanbook flex-column pattern ── */}
      <div
        id="ask-page-root"
        data-chat-root
        style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: 'var(--bg)' }}
      >
        {/* Header — flex none */}
        <div style={{
          display:      'flex',
          alignItems:   'center',
          padding:      '0 8px 0 16px',
          height:       'var(--pl-header-h, 56px)',
          flexShrink:   0,
          borderBottom: '2px solid var(--ink)',
          background:   'var(--paper)',
          gap:          '8px',
        }}>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: '20px', color: 'var(--ink)', flex: 1, lineHeight: 1 }}>
            Ask Pat
          </span>
          {messages.length > 0 && (
            <button
              onClick={(e) => {
                if (fromKeyboard(e)) focusComposer(e.currentTarget)
                handleNewChat()
              }}
              style={{
                padding: '4px 10px', fontFamily: 'var(--font-sans)', fontSize: '11px',
                textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink)',
                background: 'none', border: '2px solid var(--ink)', borderRadius: 0, cursor: 'pointer',
              }}
            >
              New chat
            </button>
          )}
          <button
            onClick={handleClose}
            aria-label="Close chat"
            style={{ width: '44px', height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink)', flexShrink: 0 }}
          >
            <ChevronDown size={22} />
          </button>
        </div>

        {/* Messages — flex 1, min-height 0, overflow-y auto */}
        <MessageList
          messages={messages}
          loading={loading}
          error={error}
          onBadgeTap={(text) => void send(text)}
          onRecClick={handleOpenRec}
        />

        {/* Composer — flex none, safe-area padding at bottom */}
        <Composer
          value={input}
          loading={loading}
          onChange={setInput}
          onSend={() => void send()}
        />
      </div>

      {/* Rec detail — stacked Modal, no keyboard involved */}
      {openRecData && (
        <Modal label={openRecData.name} onClose={() => history.back()} zIndex={1001}>
          <RecDetailContent data={openRecData} onClose={() => history.back()} />
        </Modal>
      )}
    </>
  )
}
