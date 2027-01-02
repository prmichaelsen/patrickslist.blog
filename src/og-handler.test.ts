/**
 * og-handler.test.ts
 *
 * Tests that /og/* always returns image/png — even with no BROWSER binding —
 * and that /og/home serves the static committed asset.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import puppeteer from '@cloudflare/puppeteer'
import { handleOgImage } from './og-handler'

vi.mock('@cloudflare/puppeteer', () => ({ default: { launch: vi.fn() } }))

// Minimal valid 1×1 white PNG for use as the mock static home asset.
const MOCK_PNG = new Uint8Array([
  0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00,0x00,0x00,0x0d,0x49,0x48,0x44,0x52,
  0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53,
  0xde,0x00,0x00,0x00,0x0c,0x49,0x44,0x41,0x54,0x08,0xd7,0x63,0xf8,0xcf,0xc0,0x00,
  0x00,0x00,0x02,0x00,0x01,0xe2,0x21,0xbc,0x33,0x00,0x00,0x00,0x00,0x49,0x45,0x4e,
  0x44,0xae,0x42,0x60,0x82,
])

/** D1 stub: first() yields `row` (null = no such published place). */
function makeDb(row: Record<string, unknown> | null): D1Database {
  const stmt = { bind: () => stmt, first: async () => row }
  return { prepare: () => stmt } as unknown as D1Database
}

function mockStaticFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(MOCK_PNG, { headers: { 'content-type': 'image/png' } }),
    ),
  )
}

function makeEnv(withBrowser = false): Env {
  // Note: ASSETS binding is not mocked — tests exercise the HTTP-subrequest
  // path of fetchStaticHomePng (fetch() is stubbed to return MOCK_PNG).
  return {
    KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
    DB: makeDb({ updated_at: 111 }),
    ...(withBrowser ? { BROWSER: {} } : {}),
  } as unknown as Env
}

function makeCtx(): ExecutionContext {
  return { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext
}

afterEach(() => vi.restoreAllMocks())

// ── /og/home ──────────────────────────────────────────────────────────────────

describe('/og/home — static asset, no Browser Rendering', () => {
  it('returns 200 image/png when BROWSER binding is absent', async () => {
    mockStaticFetch()
    const req = new Request('https://patrickslist.blog/og/home')
    const res = await handleOgImage(req, new URL(req.url), makeEnv(false), makeCtx())
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
  })

  it('fetches /og-home.png from the site origin', async () => {
    const spy = vi.fn().mockResolvedValue(
      new Response(MOCK_PNG, { headers: { 'content-type': 'image/png' } }),
    )
    vi.stubGlobal('fetch', spy)
    const req = new Request('https://patrickslist.blog/og/home')
    await handleOgImage(req, new URL(req.url), makeEnv(false), makeCtx())
    expect(spy).toHaveBeenCalledWith('https://patrickslist.blog/og-home.png')
  })

  it('still returns image/png when static fetch fails (tiny-PNG fallback)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network error')))
    const req = new Request('https://patrickslist.blog/og/home')
    const res = await handleOgImage(req, new URL(req.url), makeEnv(false), makeCtx())
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
  })
})

// ── /og/r/:slug — no BROWSER binding ─────────────────────────────────────────

describe('/og/r/:slug — BROWSER binding absent → static PNG fallback', () => {
  it('returns 200 image/png for a known slug when BROWSER is missing', async () => {
    mockStaticFetch()
    const req = new Request('https://patrickslist.blog/og/r/chino-bandido?v=1796883934000')
    const res = await handleOgImage(req, new URL(req.url), makeEnv(false), makeCtx())
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
  })

  it('returns 200 image/png for an unknown path', async () => {
    mockStaticFetch()
    const req = new Request('https://patrickslist.blog/og/unknown-path')
    const res = await handleOgImage(req, new URL(req.url), makeEnv(false), makeCtx())
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
  })
})

// ── KV cache hit ──────────────────────────────────────────────────────────────

describe('/og/r/:slug — KV cache hit', () => {
  it('returns cached PNG immediately without calling fetch', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    const env = {
      KV: { get: vi.fn().mockResolvedValue(MOCK_PNG.buffer), put: vi.fn() },
      DB: makeDb({ updated_at: 123 }),
    } as unknown as Env
    const req = new Request('https://patrickslist.blog/og/r/cartel?v=123')
    const res = await handleOgImage(req, new URL(req.url), env, makeCtx())

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(res.headers.get('X-OG-Cache')).toBe('HIT')
    // No subrequest needed — KV hit
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

// ── Browser render ────────────────────────────────────────────────────────────

describe('/og/r/:slug — Browser Rendering', () => {
  const SHOT = new Uint8Array([1, 2, 3])

  async function renderWith(goto: () => Promise<unknown>) {
    mockStaticFetch()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const close = vi.fn()
    vi.mocked(puppeteer.launch).mockResolvedValue({
      newPage: async () => ({ setViewport: vi.fn(), goto, screenshot: async () => SHOT }),
      close,
    } as never)
    const env = makeEnv(true)
    const url = new URL('https://patrickslist.blog/og/r/cartel')
    const res = await handleOgImage(new Request(url), url, env, makeCtx())
    expect(close).toHaveBeenCalledOnce()
    return { env, res, body: new Uint8Array(await res.arrayBuffer()) }
  }

  const answer = (status: number) => async () => ({ ok: () => status < 400, status: () => status })

  it('serves and caches the screenshot of a page that answered 200', async () => {
    const { env, res, body } = await renderWith(answer(200))
    expect(res.headers.get('X-OG-Cache')).toBe('MISS')
    expect(body).toEqual(SHOT)
    expect(env.KV.put).toHaveBeenCalledWith('og:v2:r:cartel:111', SHOT, expect.anything())
  })

  it.each([
    ['404', answer(404)],
    ['500', answer(500)],
    ['no response', async () => null],
    ['a navigation error', async () => { throw new Error('timeout') }],
  ])('serves the home card and caches nothing on %s', async (_name, goto) => {
    const { env, res, body } = await renderWith(goto)
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(body).toEqual(MOCK_PNG)
    expect(env.KV.put).not.toHaveBeenCalled()
  })
})

// ── Unknown slug and caller-chosen v ─────────────────────────────────────────

describe('/og/r/:slug — no render or cache write for bad requests', () => {
  it('serves the static PNG and never reads or writes KV for an unknown slug', async () => {
    mockStaticFetch()
    const env = { ...makeEnv(true), DB: makeDb(null) } as unknown as Env
    const req = new Request('https://patrickslist.blog/og/r/nope-zz?v=1')
    const res = await handleOgImage(req, new URL(req.url), env, makeCtx())
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(env.KV.get).not.toHaveBeenCalled()
    expect(env.KV.put).not.toHaveBeenCalled()
  })

  it('keys the cache on the row updated_at, ignoring the v the caller sent', async () => {
    mockStaticFetch()
    const env = makeEnv(false)
    const req = new Request('https://patrickslist.blog/og/r/cartel?v=attacker-1')
    await handleOgImage(req, new URL(req.url), env, makeCtx())
    expect(env.KV.get).toHaveBeenCalledWith('og:v2:r:cartel:111', 'arrayBuffer')
  })
})
