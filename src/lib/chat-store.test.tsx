// @vitest-environment jsdom
/*
 * @scry.entry
 * id: code.patrickslist-chat-store-test~050e7855
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:patrickslist", "patrickslist"]
 * summary: >
 *   Tests the shared chat state, restored text after an error and dropped replies after New chat. Also: patrickslist.
 * rationale: >
 *   Fix from the patrickslist.blog bugfinder audit of 2026-12-28.
 * applies: changing chat send or new chat
 * seeded_questions:
 *   - "Is New chat during a reply tested?"
 *   - "patrickslist-chat-store-test"
 * @scry.entry.end
 */
// Bugfinder audit 2026-12-28, findings 1, 2 and 4.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./turnstile', () => ({ getTurnstileToken: vi.fn(async () => 'tok') }))
import { ChatProvider, useChat } from './chat-store'
import type { ChatState } from './useChatState'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const box: { panel?: ChatState; page?: ChatState } = {}
function Probe({ onState }: { onState: (s: ChatState) => void }) {
  onState(useChat())
  return null
}

const res = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

async function mount(fetchImpl: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchImpl)
  const root = createRoot(document.createElement('div'))
  await act(async () => {
    root.render(
      <ChatProvider>
        <Probe onState={s => { box.panel = s }} />
        <Probe onState={s => { box.page = s }} />
      </ChatProvider>,
    )
  })
}

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

describe('shared chat state', () => {
  it('gives the panel and the page the same conversation', async () => {
    await mount(vi.fn(async () => res({ reply: 'Cartel.' })))
    await act(async () => { await box.page!.send('coffee?') })
    expect(box.panel!.messages.map(m => m.text)).toEqual(['coffee?', 'Cartel.'])
  })

  it('puts typed text back after an error', async () => {
    await mount(vi.fn(async () => res({ error: 'Slow down.' })))
    await act(async () => { box.page!.setInput('where to eat?') })
    await act(async () => { await box.page!.send() })
    expect(box.page!.error).toBe('Slow down.')
    expect(box.page!.input).toBe('where to eat?')
    expect(box.page!.messages).toEqual([])
  })

  it('leaves the box empty when an example badge fails', async () => {
    await mount(vi.fn(async () => { throw new Error('offline') }))
    await act(async () => { await box.page!.send('best tacos?') })
    expect(box.page!.input).toBe('')
  })

  it('drops a reply that arrives after New chat', async () => {
    let answer!: (r: Response) => void
    await mount(vi.fn(() => new Promise<Response>(done => { answer = done })))
    let sent!: Promise<void>
    await act(async () => { sent = box.page!.send('old question') })
    await act(async () => { box.page!.handleNewChat() })
    expect(box.page!.loading).toBe(false)
    await act(async () => { answer(res({ reply: 'old answer', session_id: 's' })); await sent })
    expect(box.page!.messages).toEqual([])
    expect(localStorage.length).toBe(0)
  })
})
