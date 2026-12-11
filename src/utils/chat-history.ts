/**
 * Shared utilities for Ask Pat conversation history.
 *
 * Used by:
 *  - api-handler.ts (server): sanitizeHistory validates client-sent history
 *  - Chat.tsx (client): sanitizeStoredMessage fixes old JSON-text bubbles,
 *    buildHistoryForSend builds the array to POST with each message
 */

export const HISTORY_CAP = 10 // max prior turns to include in each request

// ── Types ─────────────────────────────────────────────────────────────────────

export interface HistoryTurn {
  role: 'user' | 'assistant'
  content: string
}

/** Minimal client-side message shape (matches Chat.tsx Message). */
export interface StoredMessage {
  role: 'user' | 'assistant'
  text: string
  refs?: Array<{ slug: string; name: string }>
}

// ── Server-side: validate history from request body ───────────────────────────

/**
 * Sanitize a history array received from the client.
 *
 * Rules:
 *  - Input must be an array; non-arrays return []
 *  - Each turn must have role 'user'|'assistant' and a non-empty string content
 *  - Content is capped at 2000 chars per turn
 *  - Result is capped at HISTORY_CAP turns (from the end)
 *  - The resulting sequence must be valid for the Anthropic messages API:
 *    alternating user/assistant, starting with 'user'. Consecutive same-role
 *    turns and any leading 'assistant' turns are dropped.
 */
export function sanitizeHistory(raw: unknown): HistoryTurn[] {
  if (!Array.isArray(raw)) return []

  const turns: HistoryTurn[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const { role, content } = item as Record<string, unknown>
    if (role !== 'user' && role !== 'assistant') continue
    if (typeof content !== 'string') continue
    const trimmed = content.trim()
    if (!trimmed) continue
    turns.push({ role, content: trimmed.slice(0, 2000) })
  }

  // Cap to last N turns, then enforce valid alternating sequence.
  const capped = turns.slice(-HISTORY_CAP)

  const valid: HistoryTurn[] = []
  for (const turn of capped) {
    if (valid.length === 0) {
      // Anthropic messages must start with 'user'
      if (turn.role === 'user') valid.push(turn)
    } else {
      const lastRole = valid[valid.length - 1].role
      // Skip consecutive same-role turns
      if (turn.role !== lastRole) valid.push(turn)
    }
  }

  return valid
}

// ── Client-side: fix old stored messages with raw JSON text ───────────────────

/**
 * Sanitize a stored message that may have been saved before the JSON-parse
 * fix (commit ee917ca). Old assistant bubbles stored the raw gateway JSON as
 * the text field, e.g. `{"text":"…","ref`. Extract the text value cleanly.
 *
 * Clean messages pass through unchanged.
 */
export function sanitizeStoredMessage(msg: StoredMessage): StoredMessage {
  if (msg.role !== 'assistant' || !msg.text.startsWith('{')) return msg

  // ── Happy path: valid JSON ─────────────────────────────────────────────────
  try {
    const parsed = JSON.parse(msg.text) as { text?: string; refs?: unknown }
    if (typeof parsed.text === 'string') {
      const refs = Array.isArray(parsed.refs)
        ? (parsed.refs as Array<{ slug?: unknown; name?: unknown }>)
            .filter(r => r && typeof r.slug === 'string' && typeof r.name === 'string')
            .map(r => ({ slug: r.slug as string, name: r.name as string }))
        : (msg.refs ?? [])
      return { ...msg, text: parsed.text, refs }
    }
  } catch {
    // Fall through to regex salvage
  }

  // ── Salvage: truncated JSON ────────────────────────────────────────────────
  const m = msg.text.match(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/)
  if (m) {
    let text = m[1]
    try {
      text = JSON.parse(`"${m[1]}"`) as string
    } catch {
      /* use as-is */
    }
    return { ...msg, text, refs: msg.refs ?? [] }
  }

  return msg
}

// ── Client-side: build history array to send with each message ────────────────

/**
 * Build the history array from the current messages state to include in the
 * next POST /api/chat request. Sends the last HISTORY_CAP messages as prior
 * context (excluding the message being sent now, which is handled separately).
 */
export function buildHistoryForSend(messages: StoredMessage[]): HistoryTurn[] {
  return messages
    .slice(-HISTORY_CAP)
    .map(m => ({ role: m.role, content: m.text }))
}

// ── Client-side: build complete POST /api/chat request body ───────────────────

export interface ChatRequestBody {
  message:          string
  session_id:       string | null
  is_first_message: boolean
  history:          HistoryTurn[]
}

/**
 * Build the complete body object for POST /api/chat.
 *
 * Always includes `history` so multi-turn context is preserved across all
 * chat surfaces (Chat.tsx desktop panel, ask.tsx phone page).
 *
 * RULE: every surface that calls POST /api/chat MUST use this function —
 * never hand-roll the body object. The chat-history.test.ts contract test
 * verifies both known callers use it.
 */
export function buildChatRequestBody(params: {
  text:      string
  messages:  StoredMessage[]
  sessionId: string | null
}): ChatRequestBody {
  return {
    message:          params.text,
    session_id:       params.sessionId,
    is_first_message: params.messages.length === 0,
    history:          buildHistoryForSend(params.messages),
  }
}
