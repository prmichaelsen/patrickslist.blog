/** withSecurityHeaders: sets the baseline headers and keeps body and status. */
import { describe, it, expect } from 'vitest'
import worker, { withSecurityHeaders } from './worker'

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
