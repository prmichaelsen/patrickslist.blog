/** The Worker's fetch: routing, CORS, sitemap and security headers. */
// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { placesD1 } from '~/test-sqlite-d1'
import worker, { withSecurityHeaders } from './worker'

vi.mock('@tanstack/react-start/server-entry', () => ({ default: { fetch: async () => new Response('page') } }))

describe('withSecurityHeaders', () => {
  it('adds the headers and keeps status, body and existing headers', async () => {
    const res = withSecurityHeaders(new Response('hi', { status: 201, headers: { 'X-A': 'b' } }))
    expect(res.status).toBe(201)
    expect(await res.text()).toBe('hi')
    expect(res.headers.get('X-A')).toBe('b')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
    expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=')
  })
})

describe('withSecurityHeaders noindex', () => {
  it('marks a 404 page noindex and leaves other pages indexable', () => {
    expect(withSecurityHeaders(new Response('x', { status: 404 })).headers.get('X-Robots-Tag')).toBe('noindex')
    expect(withSecurityHeaders(new Response('x')).headers.get('X-Robots-Tag')).toBeNull()
  })
})

describe('plain HTTP', () => {
  it('redirects the live hosts to HTTPS, keeping path and query', async () => {
    for (const host of ['patrickslist.blog', 'www.patrickslist.blog']) {
      const res = await worker.fetch(new Request(`http://${host}/r/x?a=1`), {} as Env, {} as ExecutionContext)
      expect(res.status).toBe(301)
      expect(res.headers.get('Location')).toBe(`https://${host}/r/x?a=1`)
    }
  })
})

describe('routes', () => {
  const env = { DB: placesD1(), WRITE_TOKEN: 'right' } as unknown as Env
  const get = (path: string, init?: RequestInit) =>
    worker.fetch(new Request(`https://patrickslist.blog${path}`, init), env, {} as ExecutionContext)

  it('answers the read API', async () => {
    expect(await (await get('/api/health')).json()).toEqual({ ok: true, db: 'ok' })
    expect(await (await get('/api/recommendations')).json()).toHaveLength(1)
    expect((await get('/api/recommendations/published-bar')).status).toBe(200)
    expect((await get('/api/recommendations/draft-bar')).status).toBe(404)
    expect(await (await get('/api/categories')).json()).toEqual([{ category: 'drink', count: 1 }])
    expect((await get('/api/nope')).status).toBe(404)
  })

  it('asks for the write token on og-regen', async () => {
    expect((await get('/api/admin/og-regen', { method: 'POST' })).status).toBe(401)
  })

  it('allows only its own origin in a CORS preflight', async () => {
    for (const origin of ['https://patrickslist.blog', 'https://evil.test']) {
      const res = await get('/api/chat', { method: 'OPTIONS', headers: { Origin: origin } })
      expect(res.status).toBe(204)
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://patrickslist.blog')
    }
  })

  it('lists published places in the sitemap with the day they changed', async () => {
    const xml = await (await get('/sitemap.xml')).text()
    expect(xml).toMatch(/\/r\/published-bar<\/loc>\s*<lastmod>2026-12-25<\/lastmod>/)
    expect(xml).not.toMatch(/draft-bar|archived-bar/)
  })

  it('puts the security headers on pages', async () => {
    const res = await get('/about')
    expect(await res.text()).toBe('page')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })
})
