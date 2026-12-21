/**
 * POST /api/chat handler — Ask Pat conversation endpoint.
 */

import { listAllForChat } from '~/utils/db'
import { parseChatResponse } from '~/utils/parse-chat-response'
import { sanitizeHistory } from '~/utils/chat-history'
import { callGateway } from './gateway'
import { outdoorsGuidance } from './outdoors-guidance'
import {
  getMonthlyCost, addMonthlyCost,
  getSessionCost, addSessionCost,
  isRateLimited,
  extractSessionId, generateSessionId, sessionCookie,
  isKnownSession, registerSession,
  verifyTurnstile,
} from './kv-session'
import { DEFAULT_MONTHLY_CAP, SESSION_CAP, COST_CAP_SAFETY_FACTOR } from './constants'

function json(data: unknown, status = 200, extraHeaders?: Headers): Response {
  const h = new Headers(extraHeaders)
  h.set('Content-Type', 'application/json')
  return new Response(JSON.stringify(data), { status, headers: h })
}

function err(message: string, status: number): Response {
  return json({ error: message }, status)
}

export async function handleChat(
  request: Request,
  env:     Env,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _ctx:    ExecutionContext,
): Promise<Response> {
  if (!env.GATEWAY_TOKEN || env.CHAT_ENABLED !== '1') {
    return json({ error: 'Chat is not yet available.', available: false }, 503)
  }
  if (request.method !== 'POST') return err('Method not allowed', 405)

  const ip           = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  const cookieHeader = request.headers.get('Cookie')
  const isSecure     = new URL(request.url).protocol === 'https:'

  let body: {
    message?: string; turnstile_token?: string; history?: unknown
  }
  try { body = await request.json() } catch { return err('Invalid JSON', 400) }

  const message = (body.message ?? '').trim()
  if (!message || message.length > 500) return err('Message must be 1–500 characters.', 400)

  if (await isRateLimited(env.KV, ip)) {
    return json({
      error: "You've sent a lot of messages recently. Take a breather and try again in a few minutes.",
      rate_limited: true,
    }, 429)
  }

  // A session is valid only if the server issued it. The ID comes from the
  // cookie alone; an absent or unknown ID is a new session, which must pass
  // Turnstile before it is issued.
  let sessionId    = extractSessionId(cookieHeader)
  let isNewSession = false
  if (!sessionId || !(await isKnownSession(env.KV, sessionId))) {
    const turnstileSecret = env.TURNSTILE_SECRET_KEY
    if (turnstileSecret) {
      if (!body.turnstile_token) return json({ error: 'Human verification required.', needs_turnstile: true }, 400)
      const ok = await verifyTurnstile(body.turnstile_token, turnstileSecret, ip)
      if (!ok) return json({ error: 'Human verification failed. Please try again.', needs_turnstile: true }, 400)
    }
    sessionId    = generateSessionId()
    isNewSession = true
    await registerSession(env.KV, sessionId)
  }

  // A session registered on this request must reach the browser on every
  // response, including capped and gateway-error ones. Otherwise the visitor
  // is a new session on the next message and must pass Turnstile again.
  const responseHeaders = new Headers()
  if (isNewSession) responseHeaders.set('Set-Cookie', sessionCookie(sessionId, isSecure))

  const monthlyCapUsd = parseFloat(env.MONTHLY_SPEND_CAP_USD ?? String(DEFAULT_MONTHLY_CAP))
  // Enforce at 90 % of cap to absorb KV read-then-write race (COST_CAP_SAFETY_FACTOR)
  const enforceCapUsd = monthlyCapUsd * COST_CAP_SAFETY_FACTOR
  const monthlyCost   = await getMonthlyCost(env.KV)
  if (monthlyCost >= enforceCapUsd) {
    return json({
      reply: 'The chat is resting until next month — the monthly budget has been reached. In the meantime, browse the full list!',
      session_id: sessionId, capped: true,
    }, 200, responseHeaders)
  }

  const sessionCostSoFar = await getSessionCost(env.KV, sessionId)
  if (sessionCostSoFar >= SESSION_CAP) {
    return json({
      reply: "This session has used its share of the AI budget. Browse the full list to find what you're looking for!",
      session_id: sessionId, session_capped: true,
    }, 200, responseHeaders)
  }

  const recs = await listAllForChat(env.DB)
  const listContext = recs.map(r =>
    `[${r.category.toUpperCase()}] ${r.name}${r.address ? ` — ${r.address}` : ''}` +
    `\nSlug: ${r.slug}` +
    (r.tags?.length ? `\nTags: ${r.tags.join(', ')}` : '') +
    (r.excerpt  ? `\nSummary: ${r.excerpt}` : '') +
    (r.body_md  ? `\nNotes: ${r.body_md.slice(0, 300)}` : ''),
  ).join('\n\n')

  const systemPrompt = `You are Patrick's neighborhood guide for the Priest & University area in Tempe, Arizona. Answer questions about local food, drink, coffee, shopping, and other places using ONLY the recommendations list below — never make up places or information not in the list.

Speak in Patrick's voice: direct, friendly, opinionated, like a knowledgeable local. Keep answers concise (2–4 sentences). Mention place names naturally in your prose.

RECOMMENDATIONS LIST:
${listContext}
${outdoorsGuidance(recs.map(r => r.slug))}

Always respond with valid JSON only — no markdown, no code fences, nothing outside the JSON object:
{"text":"<your answer here>","refs":[{"slug":"<slug>","name":"<exact name from list>"}]}

Rules:
- Only recommend places from the RECOMMENDATIONS LIST above.
- Include a ref entry for every place you explicitly name in your answer. The slug is from the Slug field.
- Never invent slugs or place names.
- If nothing on the list fits, say so in the text field and return "refs":[].`

  const prior = sanitizeHistory(body.history)

  let gatewayResult: Awaited<ReturnType<typeof callGateway>>
  try {
    gatewayResult = await callGateway(env.GATEWAY_TOKEN, systemPrompt, message, 1500, prior)
  } catch (fetchErr) {
    console.error('[chat] gateway call failed:', fetchErr)
    return json({ error: 'Chat temporarily unavailable. Try again shortly.', retry: true }, 503, responseHeaders)
  }

  if (gatewayResult.stopReason === 'max_tokens') {
    console.warn('[chat] hit max_tokens — JSON may be truncated; attempting salvage')
  }

  const validSlugs = new Set(recs.map(r => r.slug))
  const { reply, refs } = parseChatResponse(gatewayResult.text, validSlugs)
  const { costUsd, inputTokens, outputTokens } = gatewayResult

  console.log(JSON.stringify({
    event: 'chat_message', session_id: sessionId,
    ip_prefix: ip.split('.').slice(0, 3).join('.'),
    input_tokens: inputTokens, output_tokens: outputTokens,
    cost_usd: costUsd, stop_reason: gatewayResult.stopReason,
    monthly_total: monthlyCost + costUsd,
  }))

  await Promise.all([
    addMonthlyCost(env.KV, costUsd),
    addSessionCost(env.KV, sessionId, costUsd),
  ])

  return json({ reply, refs, session_id: sessionId, cost_usd: costUsd, input_tokens: inputTokens, output_tokens: outputTokens }, 200, responseHeaders)
}
