// API handler for /api/* routes.
// Runs in the Cloudflare Workers edge runtime.

import { listRecommendations, getRecommendation, categoryCounts, listAllForChat } from './utils/db'

const GATEWAY_BASE = 'https://gateway.reflecttech.ai'
const AI_MODEL = 'claude-haiku-5-5'
// KV key prefixes
const KV_MONTHLY_COST = 'chat:monthly_cost'
const KV_SESSION_PREFIX = 'chat:session:'
const KV_RATELIMIT_PREFIX = 'chat:rl:'

// Turnstile verify endpoint
const TURNSTILE_VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

// ── Cost constants (Haiku 5.5 pricing per 1M tokens) ─────────────────────────
const COST_PER_INPUT_MTOK  = 0.10  // $0.10 / 1M input tokens
const COST_PER_OUTPUT_MTOK = 0.50  // $0.50 / 1M output tokens
const DEFAULT_MONTHLY_CAP  = 50.0  // $50 / month
const SESSION_CAP          = 1.0   // $1 per anonymous session

function corsHeaders(origin: string | null): Headers {
  const h = new Headers()
  h.set('Access-Control-Allow-Origin', origin ?? '*')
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

// ── KV helpers ────────────────────────────────────────────────────────────────

/** Current calendar month key: "2026-12" */
function monthKey(): string {
  return new Date().toISOString().slice(0, 7)
}

async function getMonthlyCost(kv: KVNamespace): Promise<number> {
  const val = await kv.get(`${KV_MONTHLY_COST}:${monthKey()}`)
  return val ? parseFloat(val) : 0
}

async function addMonthlyCost(kv: KVNamespace, amount: number): Promise<void> {
  const key = `${KV_MONTHLY_COST}:${monthKey()}`
  const current = await getMonthlyCost(kv)
  // TTL 60 days so old months expire
  await kv.put(key, String(current + amount), { expirationTtl: 60 * 24 * 3600 })
}

async function getSessionCost(kv: KVNamespace, sessionId: string): Promise<number> {
  const val = await kv.get(`${KV_SESSION_PREFIX}${sessionId}`)
  return val ? parseFloat(val) : 0
}

async function addSessionCost(kv: KVNamespace, sessionId: string, amount: number): Promise<void> {
  const key = `${KV_SESSION_PREFIX}${sessionId}`
  const current = await getSessionCost(kv, sessionId)
  // 30-day session TTL
  await kv.put(key, String(current + amount), { expirationTtl: 30 * 24 * 3600 })
}

/** Returns true if rate-limited (more than 10 messages in 10 minutes). */
async function isRateLimited(kv: KVNamespace, ip: string): Promise<boolean> {
  const key = `${KV_RATELIMIT_PREFIX}${ip}`
  const val = await kv.get(key)
  const count = val ? parseInt(val, 10) : 0
  if (count >= 10) return true
  // Increment; set TTL to 600s on first touch
  await kv.put(key, String(count + 1), { expirationTtl: 600 })
  return false
}

/** Extract session ID from cookies, or fall back to request body field. */
function extractSessionId(
  cookieHeader: string | null,
  bodySessionId?: string,
): string | null {
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)pl_session=([^;]+)/)
    if (match) return match[1]
  }
  return bodySessionId ?? null
}

/** Generate a random session ID (32 hex chars). */
function generateSessionId(): string {
  const arr = new Uint8Array(16)
  crypto.getRandomValues(arr)
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('')
}

/** Build Set-Cookie header for session ID (HttpOnly). */
function sessionCookie(id: string, secure: boolean): string {
  return [
    `pl_session=${id}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=2592000', // 30 days
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; ')
}

// ── Turnstile verification ────────────────────────────────────────────────────

async function verifyTurnstile(
  token: string,
  secret: string,
  ip: string,
): Promise<boolean> {
  try {
    const res = await fetch(TURNSTILE_VERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    })
    const data = await res.json() as { success: boolean }
    return data.success === true
  } catch {
    return false
  }
}

// ── Chat handler ──────────────────────────────────────────────────────────────

async function handleChat(
  request: Request,
  env: Env,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _ctx: ExecutionContext,
): Promise<Response> {
  if (!env.GATEWAY_TOKEN || env.CHAT_ENABLED !== '1') {
    return json({ error: 'Chat is not yet available.', available: false }, 503)
  }

  if (request.method !== 'POST') {
    return err('Method not allowed', 405)
  }

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const cookieHeader = request.headers.get('Cookie')
  const isSecure = new URL(request.url).protocol === 'https:'

  let body: {
    message?: string
    session_id?: string
    turnstile_token?: string
    is_first_message?: boolean
  }
  try {
    body = await request.json()
  } catch {
    return err('Invalid JSON', 400)
  }

  const message = (body.message ?? '').trim()
  if (!message || message.length > 500) {
    return err('Message must be 1–500 characters.', 400)
  }

  // Rate limit per IP
  if (await isRateLimited(env.KV, ip)) {
    return json({
      error: 'You\'ve sent a lot of messages recently. Take a breather and try again in a few minutes.',
      rate_limited: true,
    }, 429)
  }

  // Turnstile on first message
  if (body.is_first_message) {
    const turnstileSecret = env.TURNSTILE_SECRET_KEY
    if (turnstileSecret) {
      if (!body.turnstile_token) {
        return json({ error: 'Human verification required.', needs_turnstile: true }, 400)
      }
      const ok = await verifyTurnstile(body.turnstile_token, turnstileSecret, ip)
      if (!ok) {
        return json({ error: 'Human verification failed. Please try again.', needs_turnstile: true }, 400)
      }
    }
  }

  // Session management
  let sessionId = extractSessionId(cookieHeader, body.session_id)
  let isNewSession = false
  if (!sessionId) {
    sessionId = generateSessionId()
    isNewSession = true
  }

  // Monthly cap check
  const monthlyCapUsd = parseFloat(env.MONTHLY_SPEND_CAP_USD ?? String(DEFAULT_MONTHLY_CAP))
  const monthlyCost = await getMonthlyCost(env.KV)
  if (monthlyCost >= monthlyCapUsd) {
    return json({
      reply: 'The chat is resting until next month — the monthly budget has been reached. In the meantime, browse the full list!',
      session_id: sessionId,
      capped: true,
    })
  }

  // Per-session cap check
  const sessionCostSoFar = await getSessionCost(env.KV, sessionId)
  if (sessionCostSoFar >= SESSION_CAP) {
    return json({
      reply: 'This session has used its share of the AI budget. Browse the full list to find what you\'re looking for!',
      session_id: sessionId,
      session_capped: true,
    })
  }

  // Load all published recommendations for context
  const recs = await listAllForChat(env.DB)

  const listContext = recs.map(r =>
    `[${r.category.toUpperCase()}] ${r.name}${r.address ? ` — ${r.address}` : ''}` +
    `\nSlug: ${r.slug}` +
    (r.excerpt ? `\nSummary: ${r.excerpt}` : '') +
    (r.body_md ? `\nNotes: ${r.body_md.slice(0, 300)}` : ''),
  ).join('\n\n')

  const systemPrompt = `You are Patrick's neighborhood guide for the Priest & University area in Tempe, Arizona. Answer questions about local food, drink, coffee, shopping, and other places using ONLY the recommendations list below — never make up places or information not in the list.

Speak in Patrick's voice: direct, friendly, opinionated, like a knowledgeable local. Keep answers concise (2–4 sentences). Mention place names naturally in your prose.

RECOMMENDATIONS LIST:
${listContext}

Always respond with valid JSON only — no markdown, no code fences, nothing outside the JSON object:
{"text":"<your answer here>","refs":[{"slug":"<slug>","name":"<exact name from list>"}]}

Rules:
- Only recommend places from the RECOMMENDATIONS LIST above.
- Include a ref entry for every place you explicitly name in your answer. The slug is from the Slug field.
- Never invent slugs or place names.
- If nothing on the list fits, say so in the text field and return "refs":[].`

  // Call the gateway (Haiku 5.5 — no effort/extended_thinking params)
  let gatewayRes: Response
  try {
    gatewayRes = await fetch(`${GATEWAY_BASE}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${env.GATEWAY_TOKEN}`,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: 512,
        system: systemPrompt,
        messages: [{ role: 'user', content: message }],
      }),
    })
  } catch (fetchErr) {
    console.error('[chat] gateway fetch failed:', fetchErr)
    return json({ error: 'Chat temporarily unavailable. Try again shortly.', retry: true }, 503)
  }

  if (!gatewayRes.ok) {
    const errText = await gatewayRes.text().catch(() => '')
    console.error('[chat] gateway error', gatewayRes.status, errText)
    return json({ error: 'Chat temporarily unavailable. Try again shortly.', retry: true }, 503)
  }

  type GatewayResponse = {
    content?: Array<{ type: string; text?: string }>
    usage?: { input_tokens?: number; output_tokens?: number }
    stop_reason?: string
  }

  let aiBody: GatewayResponse
  try {
    aiBody = await gatewayRes.json()
  } catch {
    return json({ error: 'Chat temporarily unavailable. Try again shortly.', retry: true }, 503)
  }

  const textBlock = aiBody.content?.find(b => b.type === 'text')
  if (!textBlock?.text) {
    console.error('[chat] no text block; stop_reason=', aiBody.stop_reason)
    return json({ error: 'Chat temporarily unavailable. Try again shortly.', retry: true }, 503)
  }

  // Parse structured JSON response — fall back to plain text on failure.
  type RecRef = { slug: string; name: string }
  let reply = textBlock.text
  let refs: RecRef[] = []

  try {
    const raw = textBlock.text.trim()
    // Strip markdown code fences the model might add anyway
    const cleaned = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim()
    const parsed = JSON.parse(cleaned) as { text?: string; refs?: unknown }
    if (typeof parsed.text === 'string') {
      reply = parsed.text
      // Validate refs against published slugs
      const validSlugs = new Set(recs.map(r => r.slug))
      refs = (Array.isArray(parsed.refs) ? parsed.refs as RecRef[] : [])
        .filter(r =>
          r && typeof r.slug === 'string' &&
          typeof r.name === 'string' &&
          validSlugs.has(r.slug),
        )
    }
  } catch {
    // Model returned non-JSON — use raw text, no refs
  }

  // Calculate cost
  const inputTokens  = aiBody.usage?.input_tokens  ?? 0
  const outputTokens = aiBody.usage?.output_tokens ?? 0
  const messageCostUsd = (inputTokens / 1_000_000) * COST_PER_INPUT_MTOK +
                         (outputTokens / 1_000_000) * COST_PER_OUTPUT_MTOK

  // Log cost (non-blocking is not easily done here without ctx — do it inline)
  console.log(JSON.stringify({
    event:          'chat_message',
    session_id:     sessionId,
    ip_prefix:      ip.split('.').slice(0, 3).join('.'),
    input_tokens:   inputTokens,
    output_tokens:  outputTokens,
    cost_usd:       messageCostUsd,
    monthly_total:  monthlyCost + messageCostUsd,
  }))

  await Promise.all([
    addMonthlyCost(env.KV, messageCostUsd),
    addSessionCost(env.KV, sessionId, messageCostUsd),
  ])

  const responseHeaders = new Headers()
  if (isNewSession) {
    responseHeaders.set('Set-Cookie', sessionCookie(sessionId, isSecure))
  }

  return json({
    reply,
    refs,
    session_id:    sessionId,
    cost_usd:      messageCostUsd,
    input_tokens:  inputTokens,
    output_tokens: outputTokens,
  }, 200, responseHeaders)
}

// ── Route dispatcher ──────────────────────────────────────────────────────────

export async function handleApi(
  request: Request,
  url: URL,
  env: Env,
  ctx: ExecutionContext,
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
    const tag      = url.searchParams.get('tag') ?? undefined
    const q        = url.searchParams.get('q') ?? undefined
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

  return err('Not found', 404)
}
