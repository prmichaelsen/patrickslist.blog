/**
 * POST /api/search-ai handler — AI-enhanced search endpoint.
 */

import { listAllForChat } from '~/utils/db'
import { callGateway } from './gateway'
import { isRateLimited } from './kv-session'
import { KV_SEARCH_PREFIX, KV_SEARCH_TTL_S, KV_SEARCH_RL_PREFIX, SEARCH_RL_LIMIT } from './constants'
import { json } from './http'
import { checkMonthlyBudget, addSpend, monthSpendKey } from './spend-guard'
import { searchContext } from './rec-context'

interface AiSearchRec {
  slug:   string
  name:   string
  reason: string
}

const KV_KEY_MAX_BYTES = 512

/**
 * KV keys may be at most 512 bytes; the query cap is in characters, so a
 * CJK query of 190 characters is 570 bytes. Short queries keep a readable
 * key; longer ones use a SHA-256 hex digest of the normalized query.
 */
export async function searchCacheKey(norm: string): Promise<string> {
  const readable = `${KV_SEARCH_PREFIX}${norm}`
  const bytes    = new TextEncoder().encode(readable)
  if (bytes.length <= KV_KEY_MAX_BYTES) return readable
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(norm))
  const hex    = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
  return `${KV_SEARCH_PREFIX}sha256:${hex}`
}

export async function handleSearchAi(
  request: Request,
  env:     Env,
): Promise<Response> {
  if (!env.GATEWAY_TOKEN || env.CHAT_ENABLED !== '1') {
    return json({ error: 'Enhanced search is not yet available.', capped: false }, 503)
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: { query?: string }
  try { body = await request.json() } catch { return json({ error: 'Invalid JSON' }, 400) }

  const rawQuery = (typeof body?.query === 'string' ? body.query : '').trim()
  if (!rawQuery || rawQuery.length < 3 || rawQuery.length > 200) {
    return json({ recs: [], cached: false })
  }

  // Normalize: lowercase, collapse whitespace
  const norm     = rawQuery.toLowerCase().replace(/\s+/g, ' ')
  const cacheKey = await searchCacheKey(norm)

  // Check KV cache first (24h TTL). A KV failure must not turn a search
  // into a 500: treat it as a cache miss.
  let cached: string | null = null
  try { cached = await env.KV.get(cacheKey) } catch (e) { console.error('[search-ai] kv get failed:', e) }
  if (cached) {
    try {
      const recs = JSON.parse(cached) as AiSearchRec[]
      return json({ recs, cached: true })
    } catch { /* ignore malformed cache */ }
  }

  // Per-IP limit on uncached queries: each one is a gateway call that
  // spends the shared monthly budget (security audit 2026-12-19, finding 2).
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  if (await isRateLimited(env.KV, ip, KV_SEARCH_RL_PREFIX, SEARCH_RL_LIMIT)) {
    return json({ recs: [], cached: false, error: 'rate_limited' }, 429)
  }

  // Monthly cap, shared with chat.
  const { exceeded, monthlyCost } = await checkMonthlyBudget(env)
  if (exceeded) return json({ recs: [], cached: false, capped: true })

  const recs = await listAllForChat(env.DB)
  const listContext = searchContext(recs)

  const systemPrompt = `You are a smart search engine for Patrick's neighborhood recommendations near Priest & University, Tempe AZ.

Given a search query, return the most relevant recommendations from the list below. Each entry has a slug, category, name, optional address/excerpt, tags, and notes.

RECOMMENDATIONS:
${listContext}

Return valid JSON only — no markdown, no prose outside the JSON:
{"recs":[{"slug":"<exact-slug>","name":"<exact-name>","reason":"<one sentence why this matches the query>"}]}

Rules:
- Return up to 5 recs, ranked best-first.
- Include loosely-related matches with an honest reason (e.g. "a laid-back neighborhood bar, closest thing to a dive here").
- Return empty recs ("recs":[]) only when nothing is even loosely relevant.
- Slugs and names must be exact from the list above.
- One-line reason: concrete and specific, like "Great place to study with wifi" or "Live music most nights".`

  let result: Awaited<ReturnType<typeof callGateway>>
  try {
    result = await callGateway(env.GATEWAY_TOKEN, systemPrompt, `Search query: "${norm}"`, 1500)
  } catch (e) {
    console.error('[search-ai] gateway error:', e)
    return json({ recs: [], cached: false, error: 'unavailable' }, 503)
  }

  // A truncated reply is paid for too, so it counts toward the monthly cap.
  await addSpend(env.DB, monthSpendKey(), result.costUsd)

  if (result.stopReason === 'max_tokens') {
    console.warn('[search-ai] hit max_tokens — response may be truncated; returning empty')
    return json({ recs: [], cached: false, error: 'truncated' }, 503)
  }

  console.log(JSON.stringify({
    event: 'search_ai', query: norm,
    input_tokens: result.inputTokens, output_tokens: result.outputTokens,
    cost_usd: result.costUsd, stop_reason: result.stopReason,
    monthly_total: monthlyCost + result.costUsd,
  }))

  let aiRecs: AiSearchRec[] = []
  let parsedOk = false
  try {
    const raw     = result.text.trim()
    const cleaned = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim()
    const parsed  = JSON.parse(cleaned) as { recs?: unknown }
    const validSlugs = new Set(recs.map(r => r.slug))
    if (Array.isArray(parsed.recs)) {
      aiRecs = (parsed.recs as AiSearchRec[]).filter(r =>
        r && typeof r.slug === 'string' && typeof r.name === 'string' &&
        typeof r.reason === 'string' && validSlugs.has(r.slug),
      ).slice(0, 5)
      parsedOk = true
    }
  } catch { /* non-JSON — do NOT cache the failure */ }

  // Cache ONLY when parse succeeded (genuine empty "nothing matches" is fine to cache)
  if (parsedOk) {
    try {
      await env.KV.put(cacheKey, JSON.stringify(aiRecs), { expirationTtl: KV_SEARCH_TTL_S })
    } catch (e) { console.error('[search-ai] kv put failed:', e) }
  }

  return json({ recs: aiRecs, cached: false })
}
