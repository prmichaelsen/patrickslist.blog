/**
 * og-handler.ts
 *
 * Two responsibilities:
 *
 * 1. handleOgRenderPage(url, env) — serve the standalone HTML render page at
 *    /og-render/home and /og-render/r/:slug. These pages are screenshotted by
 *    Browser Rendering. No app shell, no React hydration — just the card HTML.
 *
 * 2. handleOgImage(request, url, env, ctx) — Browser Rendering pipeline.
 *    Checks KV cache first (cache-first prevents crawler abuse). On miss,
 *    screenshots the render page via puppeteer and stores result in KV (30d).
 *
 * KV key schema:
 *   og:v1:home              → home card PNG
 *   og:v1:r:{slug}:{v}      → place card PNG, v = updated_at unix timestamp
 *
 * URL schema:
 *   GET /og/home            → home card PNG (served fresh or from KV)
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

const SITE_ORIGIN = 'https://patrickslist.blog'
const KV_OG_TTL_S = 30 * 24 * 3600 // 30 days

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
    const rec = await env.DB
      .prepare(`SELECT name, category, excerpt, address FROM recommendations WHERE slug = ? AND status = 'published'`)
      .bind(slug)
      .first<{ name: string; category: string; excerpt: string | null; address: string | null }>()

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

  // Build the KV cache key and the render URL for this request.
  let kvKey: string
  let renderUrl: string

  if (path === '/og/home') {
    kvKey    = 'og:v1:home'
    renderUrl = `${SITE_ORIGIN}/og-render/home`
  } else {
    const slugMatch = path.match(/^\/og\/r\/([^/]+)$/)
    if (!slugMatch) return new Response('Not found', { status: 404 })

    const slug = slugMatch[1]
    const v    = url.searchParams.get('v') ?? '0'
    kvKey    = `og:v1:r:${slug}:${v}`
    renderUrl = `${SITE_ORIGIN}/og-render/r/${slug}`
  }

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

  // 2. No BROWSER binding — 503 with helpful instructions.
  if (!env.BROWSER) {
    return new Response(
      'OG rendering not configured: missing BROWSER binding.\n' +
      'Enable Cloudflare Browser Rendering for the patrickslist-blog worker in\n' +
      'the Cloudflare dashboard (Workers & Pages → patrickslist-blog → Settings → Bindings).',
      {
        status:  503,
        headers: { 'Content-Type': 'text/plain' },
      },
    )
  }

  // 3. Render via Browser Rendering, store in KV.
  let png: ArrayBuffer
  try {
    const browser = await puppeteer.launch(env.BROWSER)
    try {
      const page = await browser.newPage()
      await page.setViewport({ width: 1200, height: 630 })
      await page.goto(renderUrl, { waitUntil: 'networkidle0', timeout: 20_000 })
      png = await page.screenshot({ type: 'png' }) as unknown as ArrayBuffer
    } finally {
      await browser.close()
    }
  } catch (err) {
    console.error('[og-handler] render failed:', err)
    // Fallback: serve static home card as a 1x1 PNG redirect isn't feasible;
    // return 503 so crawlers retry later.
    return new Response('OG render failed; try again later.', {
      status:  503,
      headers: { 'Content-Type': 'text/plain' },
    })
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
 *     -d '{"key":"og:v1:home"}'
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

  await env.KV.delete(body.key)
  return new Response(JSON.stringify({ deleted: body.key }), {
    headers: { 'Content-Type': 'application/json' },
  })
}
