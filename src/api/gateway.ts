/**
 * AI gateway client for patrickslist API handlers.
 *
 * Calls the shared reflecttech gateway (Haiku 5.5) with a system
 * prompt and user message, returning the raw text block + token counts.
 */

import { GATEWAY_BASE, AI_MODEL, COST_PER_INPUT_MTOK, COST_PER_OUTPUT_MTOK } from './constants'
import type { HistoryTurn } from '~/utils/chat-history'

type GatewayResponse = {
  content?:    Array<{ type: string; text?: string }>
  usage?:      { input_tokens?: number; output_tokens?: number }
  stop_reason?: string
}

export interface GatewayResult {
  text:         string
  inputTokens:  number
  outputTokens: number
  costUsd:      number
  stopReason:   string | null
}

/**
 * Call the AI gateway with the given system prompt + user message.
 * Returns the raw text block + token counts + cost.
 * Throws on network or non-OK HTTP errors (caller handles capped/unavailable).
 *
 * @param prior - optional sanitized prior conversation turns (multi-turn context)
 */
export async function callGateway(
  gatewayToken: string,
  systemPrompt: string,
  userMessage:  string,
  maxTokens = 512,
  prior: HistoryTurn[] = [],
): Promise<GatewayResult> {
  const messages = [
    ...prior.map(t => ({ role: t.role, content: t.content })),
    { role: 'user' as const, content: userMessage },
  ]

  const res = await fetch(`${GATEWAY_BASE}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type':      'application/json',
      'Authorization':     `Bearer ${gatewayToken}`,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model:      AI_MODEL,
      max_tokens: maxTokens,
      system:     systemPrompt,
      messages,
    }),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(`gateway ${res.status}: ${errText.slice(0, 200)}`)
  }

  const body: GatewayResponse = await res.json()
  const textBlock = body.content?.find(b => b.type === 'text')
  if (!textBlock?.text) {
    throw new Error(`gateway returned no text block; stop_reason=${body.stop_reason}`)
  }

  const inputTokens  = body.usage?.input_tokens  ?? 0
  const outputTokens = body.usage?.output_tokens ?? 0
  const costUsd      = (inputTokens  / 1_000_000) * COST_PER_INPUT_MTOK +
                       (outputTokens / 1_000_000) * COST_PER_OUTPUT_MTOK
  const stopReason   = body.stop_reason ?? null

  return { text: textBlock.text, inputTokens, outputTokens, costUsd, stopReason }
}
