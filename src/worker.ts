// Custom Cloudflare Worker entry for patrickslist.blog
// Wraps TanStack Start's default entry to expose Cloudflare env
// to server functions via globalThis.__env__.

import serverEntry from '@tanstack/react-start/server-entry'
import { handleApi } from './api-handler'
import { handleOgImage, handleOgRenderPage, handleOgRegen } from './og-handler'
import { listPublishedSlugs } from './utils/db'

declare global {
  // Module-scope env set before each request so server functions can read it.
  // Safe in Cloudflare Workers: each request is isolated.
  // eslint-disable-next-line no-var
  var __env__: Env | undefined
}

const SITE_BASE = 'https://patrickslist.blog'
const LIVE_HOSTS = new Set(['patrickslist.blog', 'www.patrickslist.blog'])

// ── Static pages included in the sitemap ─────────────────────────────────────
const STATIC_PAGES: Array<{ loc: string; changefreq: string; priority: string }> = [
  { loc: '/',      changefreq: 'daily',  priority: '1.0' },
  { loc: '/about', changefreq: 'monthly', priority: '0.6' },
  { loc: '/ask',   changefreq: 'monthly', priority: '0.5' },
]

/** Build and return a sitemap.xml response, querying D1 for published recs. */
async function handleSitemap(env: Env): Promise<Response> {
  const results = await listPublishedSlugs(env.DB)

  const todayIso = new Date().toISOString().slice(0, 10)

  const urlEntries: string[] = []

  // Static pages
  for (const page of STATIC_PAGES) {
    urlEntries.push(
      `  <url>\n` +
      `    <loc>${SITE_BASE}${page.loc}</loc>\n` +
      `    <lastmod>${todayIso}</lastmod>\n` +
      `    <changefreq>${page.changefreq}</changefreq>\n` +
      `    <priority>${page.priority}</priority>\n` +
      `  </url>`,
    )
  }

  // Recommendation detail pages
  for (const rec of results) {
    const lastmod = rec.updated_at
      ? new Date(rec.updated_at).toISOString().slice(0, 10)
      : todayIso
    urlEntries.push(
      `  <url>\n` +
      `    <loc>${SITE_BASE}/r/${rec.slug}</loc>\n` +
      `    <lastmod>${lastmod}</lastmod>\n` +
      `    <changefreq>monthly</changefreq>\n` +
      `    <priority>0.8</priority>\n` +
      `  </url>`,
    )
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urlEntries.join('\n') + '\n' +
    `</urlset>\n`

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}

/** Return a custom robots.txt that references the sitemap. */
function handleRobots(): Response {
  const body = [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${SITE_BASE}/sitemap.xml`,
  ].join('\n') + '\n'

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  })
}

/**
 * Baseline security headers for SSR pages. No Content-Security-Policy here:
 * Turnstile, the Maps embed and web fonts would each need an allow-list that
 * is tested in a browser first.
 */
export function withSecurityHeaders(res: Response): Response {
  const out = new Response(res.body, res)
  out.headers.set('X-Content-Type-Options', 'nosniff')
  out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  out.headers.set('X-Frame-Options', 'SAMEORIGIN')
  out.headers.set('Strict-Transport-Security', 'max-age=31536000')
  // Unknown paths render the generic not-found page, which has no robots meta.
  if (res.status === 404) out.headers.set('X-Robots-Tag', 'noindex')
  return out
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)

    // The live hosts only: local dev runs over plain HTTP.
    if (url.protocol === 'http:' && LIVE_HOSTS.has(url.hostname)) {
      url.protocol = 'https:'
      return Response.redirect(url.toString(), 301)
    }

    // /api/* routes handled directly (no TanStack Start overhead for data routes)
    if (url.pathname.startsWith('/api/')) {
      // Admin force-regen endpoint for OG images
      if (url.pathname === '/api/admin/og-regen' && request.method === 'POST') {
        return handleOgRegen(request, env)
      }
      return handleApi(request, url, env, ctx)
    }

    // /og-render/* — standalone HTML pages screenshotted by Browser Rendering
    if (url.pathname.startsWith('/og-render/')) {
      return handleOgRenderPage(url, env)
    }

    // /og/* — OG image endpoint (Browser Rendering + KV cache)
    if (url.pathname.startsWith('/og/')) {
      return handleOgImage(request, url, env, ctx)
    }

    // /sitemap.xml — dynamic sitemap from D1
    if (url.pathname === '/sitemap.xml') {
      return handleSitemap(env)
    }

    // /robots.txt — custom robots with sitemap reference
    if (url.pathname === '/robots.txt') {
      return handleRobots()
    }

    // SSR pages via TanStack Start
    globalThis.__env__ = env
    return withSecurityHeaders(await serverEntry.fetch(request))
  },
}
