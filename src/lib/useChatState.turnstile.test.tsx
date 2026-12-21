// @vitest-environment jsdom
// A first chat message with no server session is answered needs_turnstile;
// the hook gets a token and retries once with it.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./turnstile', () => ({ getTurnstileToken: vi.fn(async () => 'tok-123') }))
import { getTurnstileToken } from './turnstile'
import { useChatState, type ChatState } from './useChatState'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const box: { state?: ChatState } = {}
function Probe({ onState }: { onState: (s: ChatState) => void }) {
  const st = useChatState()
  onState(st)
  return null
}

const res = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

async function mountAndSend(fetchImpl: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchImpl)
  const el = document.createElement('div')
  document.body.appendChild(el)
  await act(async () => { createRoot(el).render(<Probe onState={s => { box.state = s }} />) })
  await act(async () => { await box.state!.send('best coffee?') })
}

describe('useChatState Turnstile retry', () => {
  it('retries once with the token after needs_turnstile', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(res({ error: 'Human verification required.', needs_turnstile: true }))
      .mockResolvedValueOnce(res({ reply: 'Cartel.', refs: [], session_id: 'abc' }))
    await mountAndSend(f)
    expect(f).toHaveBeenCalledTimes(2)
    const first  = JSON.parse((f.mock.calls[0][1] as RequestInit).body as string)
    const second = JSON.parse((f.mock.calls[1][1] as RequestInit).body as string)
    expect(first.turnstile_token).toBeUndefined()
    expect(second.turnstile_token).toBe('tok-123')
    expect(box.state!.messages.at(-1)?.text).toBe('Cartel.')
    expect(box.state!.error).toBeNull()
  })

  it('shows an error and sends nothing more when the token cannot be obtained', async () => {
    vi.mocked(getTurnstileToken).mockRejectedValueOnce(new Error('blocked'))
    const f = vi.fn().mockResolvedValueOnce(res({ error: 'x', needs_turnstile: true }))
    await mountAndSend(f)
    expect(f).toHaveBeenCalledTimes(1)
    expect(box.state!.error).toMatch(/verify/i)
  })
})
