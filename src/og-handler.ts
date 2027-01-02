/**
 * og-handler.ts
 *
 * Two responsibilities:
 *
 * 1. handleOgRenderPage(url, env) — serve the standalone HTML render page at
 *    /og-render/home and /og-render/r/:slug. These pages are screenshotted by
 *    Browser Rendering. No app shell, no React hydration — just the card HTML.
 *
 * 2. handleOgImage(request, url, env, ctx) — OG image endpoint.
 *    /og/home        → serves committed static PNG at /og-home.png (no rendering).
 *    /og/r/:slug?v=  → Browser Rendering pipeline with KV cache (30d). Falls
 *                      back to the static home PNG on any failure — /og/* must
 *                      never return a non-image to a crawler.
 *
 * KV key schema:
 *   og:v2:r:{slug}:{v}  → place card PNG, v = updated_at in milliseconds
 *   (bumped v1→v2 on 2026-12-11 to bust stale no-excerpt cards with tag-stretch bug)
 *
 * URL schema:
 *   GET /og/home            → static committed home PNG (public/og-home.png)
 *   GET /og/r/:slug?v=:ts   → place card PNG, version-keyed by updated_at
 *   GET /og-render/home     → HTML render page (for puppeteer + direct preview)
 *   GET /og-render/r/:slug  → HTML render page (queries D1 for rec data)
 *
 * Pricing note (2026-12-11):
 *   Cloudflare Browser Rendering: 10 hr/month free on Workers Paid plan.
 *   KV 30d cache means renders are rare (edit-triggered only). Estimated
 *   renders per month: ~40 places × 1 initial + occasional edits ≈ under
 *   50 renders/month, well within free tier.
 */

import puppeteer from '@cloudflare/puppeteer'
import { renderHomeCard, renderPlaceCard } from './og-render'
import { getPublishedCardData, getPublishedUpdatedAt } from './utils/db'

const SITE_ORIGIN = 'https://patrickslist.blog'
const KV_OG_TTL_S = 30 * 24 * 3600 // 30 days
const FALLBACK_TTL_S = 300 // home card standing in for a place card
// Committed static home card — served for /og/home and as fallback for any
// failed Browser Rendering request. /og/* must always return image/png.
const STATIC_HOME_OG_URL = `${SITE_ORIGIN}/og-home.png`

/**
 * Fetch the committed static home OG PNG.
 *
 * Priority:
 *   1. env.ASSETS.fetch (CF Workers Assets binding — most reliable for internal
 *      subrequests; avoids the Worker re-routing the HTTP request to itself).
 *   2. fetch() HTTP subrequest — fallback when ASSETS binding absent.
 *   3. 1×1 transparent PNG — absolute last resort so the response is always
 *      image/png and /og/* never returns a non-image.
 */
async function fetchStaticHomePng(env?: Env, maxAge = FALLBACK_TTL_S): Promise<Response> {
  // 1. CF Workers Assets binding
  if (env?.ASSETS) {
    try {
      const r = await env.ASSETS.fetch(new Request(STATIC_HOME_OG_URL))
      if (r.ok) {
        const data = await r.arrayBuffer()
        return new Response(data, {
          headers: {
            'Content-Type':  'image/png',
            'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
            'X-OG-Cache':    'STATIC',
          },
        })
      }
    } catch (err) {
      console.error('[og-handler] ASSETS.fetch failed:', err)
    }
  }

  // 2. HTTP subrequest
  try {
    const r = await fetch(STATIC_HOME_OG_URL)
    if (r.ok) {
      const data = await r.arrayBuffer()
      return new Response(data, {
        headers: {
          'Content-Type':  'image/png',
          'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
          'X-OG-Cache':    'STATIC',
        },
      })
    }
  } catch (err) {
    console.error('[og-handler] fetchStaticHomePng HTTP subrequest failed:', err)
  }

  // 3. Last resort: 1×1 transparent PNG so /og/* always returns image/png.
  const TINY_PNG = new Uint8Array([
    0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00,0x00,0x00,0x0d,0x49,0x48,0x44,0x52,
    0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01,0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53,
    0xde,0x00,0x00,0x00,0x0c,0x49,0x44,0x41,0x54,0x08,0xd7,0x63,0xf8,0xcf,0xc0,0x00,
    0x00,0x00,0x02,0x00,0x01,0xe2,0x21,0xbc,0x33,0x00,0x00,0x00,0x00,0x49,0x45,0x4e,
    0x44,0xae,0x42,0x60,0x82,
  ])
  return new Response(TINY_PNG, {
    headers: {
      'Content-Type':  'image/png',
      'Cache-Control': 'no-cache',
      'X-OG-Cache':    'FALLBACK',
    },
  })
}

// ── Render page handler ──────────────────────────────────────────────────────

export async function handleOgRenderPage(url: URL, env: Env): Promise<Response> {
  const path = url.pathname // /og-render/home or /og-render/r/:slug

  if (path === '/og-render/home') {
    return new Response(renderHomeCard(), {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  const slugMatch = path.match(/^\/og-render\/r\/([^/]+)$/)
  if (slugMatch) {
    const slug = slugMatch[1]
    const rec = await getPublishedCardData(env.DB, slug)

    if (!rec) {
      return new Response('Place not found', { status: 404 })
    }

    return new Response(renderPlaceCard(rec), {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  return new Response('Not found', { status: 404 })
}

// ── OG image handler ─────────────────────────────────────────────────────────

export async function handleOgImage(
  _request: Request,
  url: URL,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const path = url.pathname // /og/home or /og/r/:slug

  // /og/home — committed static asset, no Browser Rendering required.
  // Home and about pages point their og:image at /og-home.png directly;
  // this route exists for backward compat (old embeds).
  if (path === '/og/home') {
    return fetchStaticHomePng(env, KV_OG_TTL_S)
  }

  // /og/r/:slug — Browser Rendering pipeline with static-PNG fallback.
  // /og/* must NEVER return a non-image to a crawler.
  const slugMatch = path.match(/^\/og\/r\/([^/]+)$/)
  if (!slugMatch) return fetchStaticHomePng(env)

  const slug = slugMatch[1]

  // Only published places are rendered, and the cache key always uses the
  // row's own updated_at, never the caller's `v`. Otherwise any slug or any
  // `v` makes a Browser Rendering run and a 30-day KV write
  // (security audit 2026-12-19, finding 3).
  let v: string
  try {
    const updatedAt = await getPublishedUpdatedAt(env.DB, slug)
    if (updatedAt === null) return fetchStaticHomePng(env)
    v = String(updatedAt)
  } catch (err) {
    console.error('[og-handler] slug lookup failed:', err)
    return fetchStaticHomePng(env)
  }

  const kvKey     = `og:v2:r:${slug}:${v}`
  const renderUrl = `${SITE_ORIGIN}/og-render/r/${encodeURIComponent(slug)}`

  // 1. Cache hit — return PNG immediately.
  const cached = await env.KV.get(kvKey, 'arrayBuffer')
  if (cached) {
    return new Response(cached, {
      headers: {
        'Content-Type':  'image/png',
        'Cache-Control': `public, max-age=${KV_OG_TTL_S}, s-maxage=${KV_OG_TTL_S}`,
        'X-OG-Cache':    'HIT',
      },
    })
  }

  // 2. No BROWSER binding — fall back to static home PNG.
  //    Wrangler binding key is "browser": { "binding": "BROWSER" } (not
  //    "browser_rendering"). If the binding is absent the Worker skips rendering
  //    and always returns a valid image.
  if (!env.BROWSER) {
    console.warn('[og-handler] BROWSER binding not configured — serving static home PNG fallback')
    return fetchStaticHomePng(env)
  }

  // 3. Render via Browser Rendering, store in KV.
  let png: ArrayBuffer
  try {
    const browser = await puppeteer.launch(env.BROWSER)
    try {
      const page = await browser.newPage()
      await page.setViewport({ width: 1200, height: 630 })
      // goto does not throw on an HTTP error, and a screenshot of an error page
      // would be cached for 30 days.
      const rendered = await page.goto(renderUrl, { waitUntil: 'networkidle0', timeout: 20_000 })
      if (!rendered?.ok()) throw new Error(`render page answered ${rendered?.status() ?? 'nothing'}`)
      png = await page.screenshot({ type: 'png' }) as unknown as ArrayBuffer
    } finally {
      await browser.close()
    }
  } catch (err) {
    console.error('[og-handler] render failed:', err)
    return fetchStaticHomePng(env)
  }

  // Store in KV (non-blocking — waitUntil so the response can return quickly).
  ctx.waitUntil(
    env.KV.put(kvKey, png, {
      expirationTtl: KV_OG_TTL_S,
    }),
  )

  return new Response(png, {
    headers: {
      'Content-Type':  'image/png',
      'Cache-Control': `public, max-age=${KV_OG_TTL_S}, s-maxage=${KV_OG_TTL_S}`,
      'X-OG-Cache':    'MISS',
    },
  })
}

/**
 * Force-regen helper: delete a KV key so the next request re-renders.
 * Called by POST /api/admin/og-regen (requires WRITE_TOKEN header).
 *
 * Usage:
 *   curl -X POST https://patrickslist.blog/api/admin/og-regen \
 *     -H "Authorization: Bearer <WRITE_TOKEN>" \
 *     -H "Content-Type: application/json" \
 *     -d '{"key":"og:v2:r:chino-bandido:1798452719136"}'
 *
 * Or use the helper script: scripts/regen-og.sh
 */
export async function handleOgRegen(request: Request, env: Env): Promise<Response> {
  const auth = request.headers.get('Authorization')
  const writeToken = env.WRITE_TOKEN
  if (!writeToken || auth !== `Bearer ${writeToken}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  let body: { key?: string }
  try {
    body = await request.json() as { key?: string }
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  if (!body.key || typeof body.key !== 'string') {
    return new Response('{"error":"key required"}', {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // This token refreshes images only. The same namespace holds sessions and
  // rate-limit counters.
  if (!body.key.startsWith('og:')) {
    return new Response('{"error":"key must start with og:"}', {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  await env.KV.delete(body.key)
  return new Response(JSON.stringify({ deleted: body.key }), {
    headers: { 'Content-Type': 'application/json' },
  })
}
