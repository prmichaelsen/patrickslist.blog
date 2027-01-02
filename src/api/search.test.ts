/**
 * handleSearchAi tests: cache order, spend cap, truncation, slug filtering
 * and the rule that only a successful parse is cached.
 */

import { describe, it, expect, afterEach, vi } from 'vitest'
import { handleSearchAi } from './search'
import { makeKv, makeDb, gatewayReply, stubFetch } from './test-helpers'
import { COST_CAP_SAFETY_FACTOR, DEFAULT_MONTHLY_CAP, KV_SEARCH_TTL_S } from './constants'

const ROWS = [
  { id: '1', name: 'Cartel', slug: 'cartel', category: 'coffee', tags_csv: null },
  { id: '2', name: 'Bar', slug: 'bar', category: 'drink', tags_csv: null },
]
const MONTH = new Date().toISOString().slice(0, 7)

function makeEnv(over: Record<string, unknown> = {}) {
  const env = { KV: makeKv(), DB: makeDb(ROWS), GATEWAY_TOKEN: 'tok', CHAT_ENABLED: '1', ...over } as unknown as Env
  return { env, KV: env.KV as ReturnType<typeof makeKv>, DB: env.DB as unknown as ReturnType<typeof makeDb> }
}
const post = (body: unknown, method = 'POST') => new Request('https://patrickslist.blog/api/search-ai', {
  method, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
})
const rec = (slug: string) => ({ slug, name: slug, reason: 'because' })
const reply = (recs: unknown[]) => gatewayReply(JSON.stringify({ recs }))

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('handleSearchAi multibyte query', () => {
  it('a 190-character CJK query (570 bytes) is served, cached under a hashed key', async () => {
    const { env, KV } = makeEnv()
    stubFetch(reply([rec('cartel')]))
    const res = await handleSearchAi(post({ query: '日'.repeat(190) }), env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ recs: [rec('cartel')], cached: false })
    const key = KV.puts.map(p => p.key).find(k => k.startsWith('search:v1:'))!
    expect(new TextEncoder().encode(key).length).toBeLessThanOrEqual(512)
    expect(key).toMatch(/^search:v1:sha256:[0-9a-f]{64}$/)
    stubFetch(reply([]))
    const again = await (await handleSearchAi(post({ query: '日'.repeat(190) }), env)).json()
    expect(again).toEqual({ recs: [rec('cartel')], cached: true })
  })

  it('a KV read that throws is a cache miss, not a 500', async () => {
    const { env, KV } = makeEnv()
    const realGet = KV.get.bind(KV) as (k: string) => Promise<string | null>
    KV.get = (async (k: string) => {
      if (k.startsWith('search:v1:')) throw new Error('KV GET failed: 414')
      return realGet(k)
    }) as never
    stubFetch(reply([rec('cartel')]))
    const res = await handleSearchAi(post({ query: 'good coffee' }), env)
    expect(res.status).toBe(200)
  })
})

describe('handleSearchAi', () => {
  it('503 when disabled, 405 on GET, 400 on bad JSON', async () => {
    expect((await handleSearchAi(post({ query: 'coffee' }), makeEnv({ CHAT_ENABLED: '0' }).env)).status).toBe(503)
    expect((await handleSearchAi(post(null, 'GET'), makeEnv().env)).status).toBe(405)
    expect((await handleSearchAi(post('{x'), makeEnv().env)).status).toBe(400)
  })

  it('returns empty recs without a gateway call for queries under 3 or over 200 chars', async () => {
    const { env } = makeEnv()
    const f = stubFetch(reply([rec('cartel')]))
    for (const q of ['ab', ' ', 'x'.repeat(201)]) {
      const body = await (await handleSearchAi(post({ query: q }), env)).json() as { recs: unknown[] }
      expect(body.recs).toEqual([])
    }
    expect(f).not.toHaveBeenCalled()
  })

  it('serves a cached result before checking the spend cap', async () => {
    const { env, KV, DB } = makeEnv()
    await KV.put('search:v1:good coffee', JSON.stringify([rec('cartel')]))
    DB.spend[`month:${MONTH}`] = 1000 // far over the cap
    const f = stubFetch(reply([]))
    const body = await (await handleSearchAi(post({ query: '  Good   COFFEE ' }), env)).json() as
      { cached: boolean; recs: unknown[] }
    expect(body.cached).toBe(true)
    expect(body.recs).toHaveLength(1)
    expect(f).not.toHaveBeenCalled()
  })

  it('returns capped at 90% of the monthly cap without calling the gateway', async () => {
    const { env, DB } = makeEnv()
    DB.spend[`month:${MONTH}`] = DEFAULT_MONTHLY_CAP * COST_CAP_SAFETY_FACTOR
    const f = stubFetch(reply([rec('cartel')]))
    const body = await (await handleSearchAi(post({ query: 'coffee' }), env)).json() as { capped: boolean }
    expect(body.capped).toBe(true)
    expect(f).not.toHaveBeenCalled()
  })

  it('503 unavailable when the gateway throws; nothing cached, no cost written', async () => {
    const { env, KV } = makeEnv()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubFetch(new Error('down'))
    expect((await handleSearchAi(post({ query: 'coffee' }), env)).status).toBe(503)
    expect(KV.puts.filter(p => !p.key.startsWith('search:rl:'))).toHaveLength(0)
  })

  it('503 truncated on stop_reason max_tokens; nothing cached, cost recorded', async () => {
    const { env, KV, DB } = makeEnv()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    stubFetch(gatewayReply('{"recs":[{"slug":"cart', { stop: 'max_tokens' }))
    const res = await handleSearchAi(post({ query: 'coffee' }), env)
    expect(res.status).toBe(503)
    expect((await res.json() as { error: string }).error).toBe('truncated')
    expect(Object.values(DB.spend)).toEqual([expect.any(Number)])
    expect(Object.values(DB.spend)[0]).toBeGreaterThan(0)
    expect(KV.puts.filter(p => !p.key.startsWith('search:rl:'))).toHaveLength(0)
  })

  it('drops slugs not on the list and caches with a 24h TTL', async () => {
    const { env, KV } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    stubFetch(reply([rec('cartel'), rec('ghost'), rec('bar')]))
    const body = await (await handleSearchAi(post({ query: 'coffee' }), env)).json() as
      { recs: Array<{ slug: string }>; cached: boolean }
    expect(body.recs.map(r => r.slug)).toEqual(['cartel', 'bar'])
    expect(body.cached).toBe(false)
    const cachePut = KV.puts.find(p => p.key === 'search:v1:coffee')
    expect(cachePut?.opts).toEqual({ expirationTtl: KV_SEARCH_TTL_S })
  })

  it('does not cache a non-JSON reply but still records its cost', async () => {
    const { env, KV, DB } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    stubFetch(gatewayReply('Sorry, here are some places'))
    const body = await (await handleSearchAi(post({ query: 'coffee' }), env)).json() as { recs: unknown[] }
    expect(body.recs).toEqual([])
    expect(KV.puts.some(p => p.key.startsWith('search:v1:'))).toBe(false)
    expect(DB.spend[`month:${MONTH}`]).toBeGreaterThan(0)
  })

  it('caches a genuine empty result', async () => {
    const { env, KV } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    stubFetch(reply([]))
    await handleSearchAi(post({ query: 'unicorn rides' }), env)
    expect(KV.store['search:v1:unicorn rides']).toBe('[]')
  })

  it('parses a reply wrapped in a code fence', async () => {
    const { env } = makeEnv()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    stubFetch(gatewayReply('```json\n{"recs":[{"slug":"bar","name":"Bar","reason":"r"}]}\n```'))
    const body = await (await handleSearchAi(post({ query: 'drinks' }), env)).json() as { recs: unknown[] }
    expect(body.recs).toHaveLength(1)
  })

  it('429 once an IP has made 20 uncached queries; cached hits are not counted', async () => {
    const { env, KV } = makeEnv()
    await KV.put('search:rl:9.9.9.9', `20@${Math.floor(Date.now() / 1000) + 300}`)
    await KV.put('search:v1:coffee', JSON.stringify([rec('cartel')]))
    const f = stubFetch(reply([rec('cartel')]))
    const withIp = (q: string) => new Request('https://patrickslist.blog/api/search-ai', {
      method: 'POST', body: JSON.stringify({ query: q }), headers: { 'CF-Connecting-IP': '9.9.9.9' },
    })
    expect((await handleSearchAi(withIp('coffee'), env)).status).toBe(200)
    expect((await handleSearchAi(withIp('something new'), env)).status).toBe(429)
    expect(f).not.toHaveBeenCalled()
  })
})
