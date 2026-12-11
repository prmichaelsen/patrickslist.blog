/**
 * Parsing and salvage logic for the Ask Pat chat JSON response.
 *
 * The gateway always returns JSON shaped like:
 *   {"text":"<reply>","refs":[{"slug":"...","name":"..."},…]}
 *
 * When max_tokens truncates the output mid-stream the JSON is broken and
 * JSON.parse throws. This module recovers gracefully:
 *
 *   1. Happy path  — JSON.parse succeeds; extract text + validate refs.
 *   2. Salvage     — partial JSON: regex-extract the "text" value even when
 *                    "refs" and the closing brace are missing.
 *   3. Total miss  — not JSON at all; return a friendly retry message.
 *
 * Extracted into its own module so unit tests do not need a Worker runtime.
 */

export type RecRef = { slug: string; name: string }

export type ParseResult = {
  /** The user-visible reply string — never raw JSON. */
  reply: string
  /** Validated recommendation chips (empty on salvage/miss). */
  refs: RecRef[]
  /** true when the response was truncated or non-JSON (no chips). */
  salvaged: boolean
}

/**
 * Parse a structured chat response from the AI gateway.
 *
 * @param raw        - raw text from the gateway (may be truncated JSON)
 * @param validSlugs - set of published recommendation slugs for ref validation
 */
export function parseChatResponse(
  raw: string,
  validSlugs: Set<string>,
): ParseResult {
  // Strip markdown code fences the model might emit despite the prompt.
  const cleaned = raw.trim()
    .replace(/^```(?:json)?\n?/, '')
    .replace(/\n?```$/, '')
    .trim()

  // ── Happy path: well-formed JSON ────────────────────────────────────────
  try {
    const parsed = JSON.parse(cleaned) as { text?: string; refs?: unknown }
    if (typeof parsed.text === 'string') {
      const refs: RecRef[] = (
        Array.isArray(parsed.refs) ? (parsed.refs as RecRef[]) : []
      ).filter(
        r =>
          r &&
          typeof r.slug === 'string' &&
          typeof r.name === 'string' &&
          validSlugs.has(r.slug),
      )
      return { reply: parsed.text, refs, salvaged: false }
    }
  } catch {
    // Fall through to salvage.
  }

  // ── Partial-JSON salvage ────────────────────────────────────────────────
  // The "text" value is emitted before "refs", so a max_tokens cut usually
  // lands after the text value is complete but before the refs array closes.
  // This regex extracts the value even when the rest of the object is absent.
  const m = cleaned.match(/"text"\s*:\s*"((?:[^"\\]|\\.)*)"/)
  if (m) {
    let salvaged = m[1]
    // JSON-decode the captured group to handle \n, \", \\ escape sequences.
    try {
      salvaged = JSON.parse(`"${m[1]}"`) as string
    } catch {
      /* use as-is on decode failure */
    }
    return { reply: salvaged, refs: [], salvaged: true }
  }

  // ── Total miss: not JSON at all ─────────────────────────────────────────
  return {
    reply: "Sorry, I had a problem putting that answer together — try asking again.",
    refs: [],
    salvaged: true,
  }
}
