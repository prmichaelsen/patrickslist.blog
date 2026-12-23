/**
 * API dispatcher for /api/* routes.
 * Runs in the Cloudflare Workers edge runtime.
 *
 * Router. Handled inline with D1 queries:
 *   GET /api/health, /api/recommendations, /api/recommendations/:slug,
 *   GET /api/categories
 * Delegated to src/api/:
 *   chat.ts     POST /api/chat
 *   search.ts   POST /api/search-ai
 * (POST /api/admin/og-regen is routed in src/worker.ts.)
 */

import { listRecommendations, getRecommendation, categoryCounts } from './utils/db'
import { handleChat } from './api/chat'
import { handleSearchAi } from './api/search'

// ── Response helpers ──────────────────────────────────────────────────────────

const ALLOWED_ORIGINS = new Set(['https://patrickslist.blog'])

function corsHeaders(origin: string | null): Headers {
  const h = new Headers()
  // Only reflect origins we explicitly allow. Requests from other origins
  // get patrickslist.blog in the header, which won't match — the browser
  // then blocks the request, preventing cross-origin abuse of cost-incurring
  // endpoints (/api/chat, /api/search-ai).
  const allowed = origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://patrickslist.blog'
  h.set('Access-Control-Allow-Origin', allowed)
  h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  h.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  return h
}

function json(data: unknown, status = 200, extraHeaders?: Headers): Response {
  const h = new Headers(extraHeaders)
  h.set('Content-Type', 'application/json')
  return new Response(JSON.stringify(data), { status, headers: h })
}

function err(message: string, status: number): Response {
  return json({ error: message }, status)
}

// ── Route dispatcher ──────────────────────────────────────────────────────────

export async function handleApi(
  request: Request,
  url:     URL,
  env:     Env,
  ctx:     ExecutionContext,
): Promise<Response> {
  const origin = request.headers.get('Origin')

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) })
  }

  const path = url.pathname

  // GET /api/health
  if (path === '/api/health' && request.method === 'GET') {
    try {
      await env.DB.prepare('SELECT 1').first()
      return json({ ok: true, db: 'ok' })
    } catch {
      return json({ ok: false, db: 'down' }, 503)
    }
  }

  // GET /api/recommendations
  if (path === '/api/recommendations' && request.method === 'GET') {
    const category = url.searchParams.get('category') ?? undefined
    const tag      = url.searchParams.get('tag')      ?? undefined
    const q        = url.searchParams.get('q')        ?? undefined
    try {
      const recs = await listRecommendations(env.DB, { category, tag, q })
      return json(recs)
    } catch (e) {
      console.error('[api/recommendations]', e)
      return err('Internal error', 500)
    }
  }

  // GET /api/recommendations/:slug
  const slugMatch = path.match(/^\/api\/recommendations\/([^/]+)$/)
  if (slugMatch && request.method === 'GET') {
    try {
      const rec = await getRecommendation(env.DB, slugMatch[1])
      if (!rec) return err('Not found', 404)
      return json(rec)
    } catch (e) {
      console.error('[api/recommendations/:slug]', e)
      return err('Internal error', 500)
    }
  }

  // GET /api/categories
  if (path === '/api/categories' && request.method === 'GET') {
    try {
      const counts = await categoryCounts(env.DB)
      return json(counts)
    } catch (e) {
      console.error('[api/categories]', e)
      return err('Internal error', 500)
    }
  }

  // POST /api/chat
  if (path === '/api/chat' && request.method === 'POST') {
    return handleChat(request, env, ctx)
  }

  // POST /api/search-ai
  if (path === '/api/search-ai' && request.method === 'POST') {
    return handleSearchAi(request, env)
  }

  return err('Not found', 404)
}
