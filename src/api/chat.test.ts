/**
 * handleChat guard-order and cost tests. The chat endpoint spends money
 * on every call that reaches the gateway, so each guard is pinned: a call
 * rejected by a guard must not reach the gateway or write cost to KV.
 */

import { describe, it, expect, afterEach, vi } from 'vitest'
import { handleChat } from './chat'
import { makeKv, makeDb, gatewayReply, stubFetch } from './test-helpers'
import { SESSION_CAP, COST_CAP_SAFETY_FACTOR, DEFAULT_MONTHLY_CAP, TURNSTILE_VERIFY } from './constants'

const ROWS = [
  { id: '1', name: 'Cartel Coffee Lab', slug: 'cartel', category: 'coffee',
    excerpt: 'Good coffee', body_md: 'Notes', address: '225 W University', tags_csv: 'wifi' },
]
const OK_REPLY = '{"text":"Try Cartel.","refs":[{"slug":"cartel","name":"Cartel Coffee Lab"},{"slug":"fake","name":"Fake"}]}'
const MONTH = new Date().toISOString().slice(0, 7)
const ctx = {} as ExecutionContext

function makeEnv(over: Record<string, unknown> = {}) {
  const KV = makeKv()
  const env = { KV, DB: makeDb(ROWS), GATEWAY_TOKEN: 'tok', CHAT_ENABLED: '1', ...over } as unknown as Env
  return { env, KV: env.KV as ReturnType<typeof makeKv> }
}

function post(body: unknown, headers: Record<string, string> = {}, method = 'POST') {
  return new Request('https://patrickslist.blog/api/chat', {
    method,
    headers: { 'CF-Connecting-IP': '9.9.9.9', ...headers },
    body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  })
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('handleChat guards', () => {
  it('503 when CHAT_ENABLED is not "1"', async () => {
    const { env } = makeEnv({ CHAT_ENABLED: '0' })
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }), env, ctx)
    expect(res.status).toBe(503)
    expect(f).not.toHaveBeenCalled()
  })

  it('503 when GATEWAY_TOKEN is unset', async () => {
    const { env } = makeEnv({ GATEWAY_TOKEN: undefined })
    expect((await handleChat(post({ message: 'hi' }), env, ctx)).status).toBe(503)
  })

  it('405 on a non-POST request', async () => {
    const { env } = makeEnv()
    expect((await handleChat(post(null, {}, 'GET'), env, ctx)).status).toBe(405)
  })

  it('400 on invalid JSON, empty message and a message over 500 chars', async () => {
    const { env } = makeEnv()
    const f = stubFetch(gatewayReply(OK_REPLY))
    expect((await handleChat(post('{nope'), env, ctx)).status).toBe(400)
    expect((await handleChat(post({ message: '   ' }), env, ctx)).status).toBe(400)
    expect((await handleChat(post({ message: 'x'.repeat(501) }), env, ctx)).status).toBe(400)
    expect(f).not.toHaveBeenCalled()
  })

  it('accepts a message of exactly 500 chars', async () => {
    const { env } = makeEnv()
    stubFetch(gatewayReply(OK_REPLY))
    expect((await handleChat(post({ message: 'x'.repeat(500) }), env, ctx)).status).toBe(200)
  })

  it('429 when the IP is rate limited, with no gateway call', async () => {
    const { env, KV } = makeEnv()
    await KV.put('chat:rl:9.9.9.9', `10@${Math.floor(Date.now() / 1000) + 300}`)
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }), env, ctx)
    expect(res.status).toBe(429)
    expect((await res.json() as { rate_limited: boolean }).rate_limited).toBe(true)
    expect(f).not.toHaveBeenCalled()
  })

  it('checks the rate limit before Turnstile', async () => {
    const { env, KV } = makeEnv({ TURNSTILE_SECRET_KEY: 's' })
    await KV.put('chat:rl:9.9.9.9', `10@${Math.floor(Date.now() / 1000) + 300}`)
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }), env, ctx)
    expect(res.status).toBe(429)
    expect(f).not.toHaveBeenCalled()
  })
})

const SID = 'a'.repeat(32)

describe('handleChat Turnstile and server-issued sessions', () => {
  it('400 needs_turnstile when there is no session and no token', async () => {
    const { env } = makeEnv({ TURNSTILE_SECRET_KEY: 's' })
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }), env, ctx)
    expect(res.status).toBe(400)
    expect((await res.json() as { needs_turnstile: boolean }).needs_turnstile).toBe(true)
    expect(f).not.toHaveBeenCalled()
  })

  it('400 when verification fails, no session is registered, gateway never called', async () => {
    const { env, KV } = makeEnv({ TURNSTILE_SECRET_KEY: 's' })
    const f = vi.fn(async (url: string) =>
      url === TURNSTILE_VERIFY ? new Response('{"success":false}') : gatewayReply(OK_REPLY))
    vi.stubGlobal('fetch', f)
    const res = await handleChat(post({ message: 'hi', turnstile_token: 't' }), env, ctx)
    expect(res.status).toBe(400)
    expect(f.mock.calls.every(c => c[0] === TURNSTILE_VERIFY)).toBe(true)
    expect(KV.puts.some(p => p.key.startsWith('chat:sid:'))).toBe(false)
  })

  it('issues and registers a session when verification succeeds', async () => {
    const { env, KV } = makeEnv({ TURNSTILE_SECRET_KEY: 's' })
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url === TURNSTILE_VERIFY ? new Response('{"success":true}') : gatewayReply(OK_REPLY)))
    const res = await handleChat(post({ message: 'hi', turnstile_token: 't' }), env, ctx)
    expect(res.status).toBe(200)
    const id = (await res.json() as { session_id: string }).session_id
    expect(id).toMatch(/^[0-9a-f]{32}$/)
    expect(KV.store[`chat:sid:${id}`]).toBe('1')
    expect(res.headers.get('Set-Cookie')).toContain(`pl_session=${id}`)
  })

  it('skips Turnstile for a session the server issued', async () => {
    const { env, KV } = makeEnv({ TURNSTILE_SECRET_KEY: 's' })
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await KV.put(`chat:sid:${SID}`, '1')
    const f = vi.fn(async (url: string) =>
      url === TURNSTILE_VERIFY ? new Response('{"success":false}') : gatewayReply(OK_REPLY))
    vi.stubGlobal('fetch', f)
    const res = await handleChat(post({ message: 'hi' }, { Cookie: `pl_session=${SID}` }), env, ctx)
    expect(res.status).toBe(200)
    expect(f.mock.calls.every(c => c[0] !== TURNSTILE_VERIFY)).toBe(true)
  })

  it('treats a cookie the server never issued as no session', async () => {
    const { env } = makeEnv({ TURNSTILE_SECRET_KEY: 's' })
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }, { Cookie: `pl_session=${SID}` }), env, ctx)
    expect(res.status).toBe(400)
    expect(f).not.toHaveBeenCalled()
  })

  it('ignores session_id and is_first_message in the body (the old bypass)', async () => {
    const { env } = makeEnv({ TURNSTILE_SECRET_KEY: 's' })
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(
      post({ message: 'hi', session_id: SID, is_first_message: false }), env, ctx)
    expect(res.status).toBe(400)
    expect(f).not.toHaveBeenCalled()
  })

  it('a fresh body session_id never gets its own spend counter', async () => {
    const { env, KV } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    stubFetch(gatewayReply(OK_REPLY))
    await handleChat(post({ message: 'hi', session_id: 'chosen-by-client' }), env, ctx)
    expect(KV.store['chat:session:chosen-by-client']).toBeUndefined()
  })
})

describe('handleChat spend caps', () => {
  it('returns capped at 90% of the monthly cap without calling the gateway', async () => {
    const { env, KV } = makeEnv()
    await KV.put(`chat:monthly_cost:${MONTH}`, String(DEFAULT_MONTHLY_CAP * COST_CAP_SAFETY_FACTOR))
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }), env, ctx)
    expect((await res.json() as { capped: boolean }).capped).toBe(true)
    expect(f).not.toHaveBeenCalled()
  })

  it('honours MONTHLY_SPEND_CAP_USD from the environment', async () => {
    const { env, KV } = makeEnv({ MONTHLY_SPEND_CAP_USD: '10' })
    await KV.put(`chat:monthly_cost:${MONTH}`, '9')
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }), env, ctx)
    expect((await res.json() as { capped: boolean }).capped).toBe(true)
    expect(f).not.toHaveBeenCalled()
  })

  it('returns session_capped once the session has spent SESSION_CAP', async () => {
    const { env, KV } = makeEnv()
    await KV.put(`chat:sid:${SID}`, '1')
    await KV.put(`chat:session:${SID}`, String(SESSION_CAP))
    const f = stubFetch(gatewayReply(OK_REPLY))
    const res = await handleChat(post({ message: 'hi' }, { Cookie: `pl_session=${SID}` }), env, ctx)
    expect((await res.json() as { session_capped: boolean }).session_capped).toBe(true)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('handleChat gateway call', () => {
  it('503 retry when the gateway fails, and no cost is written', async () => {
    const { env, KV } = makeEnv()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFetch(new Error('network down'))
    const res = await handleChat(post({ message: 'hi' }), env, ctx)
    expect(res.status).toBe(503)
    expect(KV.puts.some(p => p.key.startsWith('chat:monthly_cost'))).toBe(false)
  })

  it('writes the call cost to the monthly and session counters', async () => {
    const { env, KV } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await KV.put(`chat:sid:${SID}`, '1')
    stubFetch(gatewayReply(OK_REPLY, { input: 1_000_000, output: 1_000_000 }))
    const res = await handleChat(post({ message: 'hi' }, { Cookie: `pl_session=${SID}` }), env, ctx)
    const body = await res.json() as { cost_usd: number }
    expect(body.cost_usd).toBeCloseTo(0.6, 6) // $0.10 in + $0.50 out per MTok
    expect(parseFloat(KV.store[`chat:monthly_cost:${MONTH}`])).toBeCloseTo(0.6, 6)
    expect(parseFloat(KV.store[`chat:session:${SID}`])).toBeCloseTo(0.6, 6)
  })

  it('returns the reply, drops refs whose slug is not on the list', async () => {
    const { env } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    stubFetch(gatewayReply(OK_REPLY))
    const body = await (await handleChat(post({ message: 'hi' }), env, ctx)).json() as
      { reply: string; refs: Array<{ slug: string }> }
    expect(body.reply).toBe('Try Cartel.')
    expect(body.refs.map(r => r.slug)).toEqual(['cartel'])
  })

  it('sets a session cookie only for a new session', async () => {
    const { env, KV } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    stubFetch(gatewayReply(OK_REPLY))
    const fresh = await handleChat(post({ message: 'hi' }), env, ctx)
    expect(fresh.headers.get('Set-Cookie')).toMatch(/^pl_session=[0-9a-f]{32}/)
    await KV.put(`chat:sid:${SID}`, '1')
    const existing = await handleChat(post({ message: 'hi' }, { Cookie: `pl_session=${SID}` }), env, ctx)
    expect(existing.headers.get('Set-Cookie')).toBeNull()
  })

  it('sets the cookie for a new session on the capped and gateway-error paths too', async () => {
    const cookie = /^pl_session=[0-9a-f]{32}/
    const capped = makeEnv()
    await capped.KV.put(`chat:monthly_cost:${MONTH}`, '1000')
    const r1 = await handleChat(post({ message: 'hi' }), capped.env, ctx)
    expect((await r1.json() as { capped: boolean }).capped).toBe(true)
    expect(r1.headers.get('Set-Cookie')).toMatch(cookie)

    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFetch(new Error('network down'))
    const r2 = await handleChat(post({ message: 'hi' }), makeEnv().env, ctx)
    expect(r2.status).toBe(503)
    expect(r2.headers.get('Set-Cookie')).toMatch(cookie)
  })

  it('returns a friendly reply, never raw JSON, when the output is truncated', async () => {
    const { env } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    stubFetch(gatewayReply('{"text":"Cartel is great, also', { stop: 'max_tokens' }))
    const body = await (await handleChat(post({ message: 'hi' }), env, ctx)).json() as { reply: string }
    expect(body.reply).not.toContain('{"text"')
  })
})
