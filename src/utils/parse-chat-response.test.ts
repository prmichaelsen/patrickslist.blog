import { describe, it, expect } from 'vitest'
import { parseChatResponse } from './parse-chat-response'

const SLUGS = new Set(['spinatos-pizza', 'cornish-pasty-co', 'cartel-coffee'])

// ── Happy path ────────────────────────────────────────────────────────────────

describe('parseChatResponse — happy path', () => {
  it('parses valid JSON with matching refs', () => {
    const raw = JSON.stringify({
      text: "Try Spinato's Pizza.",
      refs: [{ slug: 'spinatos-pizza', name: "Spinato's Pizza" }],
    })
    const { reply, refs, salvaged } = parseChatResponse(raw, SLUGS)
    expect(reply).toBe("Try Spinato's Pizza.")
    expect(refs).toHaveLength(1)
    expect(refs[0].slug).toBe('spinatos-pizza')
    expect(salvaged).toBe(false)
  })

  it('filters out refs with unknown slugs', () => {
    const raw = JSON.stringify({
      text: 'Try somewhere.',
      refs: [{ slug: 'unknown-place', name: 'Mystery Bar' }],
    })
    const { refs } = parseChatResponse(raw, SLUGS)
    expect(refs).toHaveLength(0)
  })

  it('allows empty refs array', () => {
    const raw = JSON.stringify({ text: 'Nothing fits.', refs: [] })
    const { reply, refs } = parseChatResponse(raw, SLUGS)
    expect(reply).toBe('Nothing fits.')
    expect(refs).toHaveLength(0)
  })

  it('strips markdown code fences', () => {
    const raw = '```json\n{"text":"Hello","refs":[]}\n```'
    const { reply, salvaged } = parseChatResponse(raw, SLUGS)
    expect(reply).toBe('Hello')
    expect(salvaged).toBe(false)
  })

  it('strips plain code fences without language tag', () => {
    const raw = '```\n{"text":"Hi","refs":[]}\n```'
    const { reply } = parseChatResponse(raw, SLUGS)
    expect(reply).toBe('Hi')
  })
})

// ── Salvage: truncated JSON ───────────────────────────────────────────────────

describe('parseChatResponse — truncated JSON salvage (bug regression)', () => {
  it('salvages text from bug-report truncation pattern', () => {
    // Exact shape from the originator's screenshot: text value is complete
    // but the JSON is cut off mid-"refs" key name.
    const raw =
      `{"text":"Depends on what you're after, but I'd start with Spinato's ` +
      `Pizza. Cornish Pasty Co. has excellent vegan and vegetarian options.","ref`
    const { reply, refs, salvaged } = parseChatResponse(raw, SLUGS)
    expect(reply).toContain("Spinato's Pizza")
    expect(reply).not.toMatch(/^\{"text"/)   // must NOT start with raw JSON
    expect(refs).toHaveLength(0)
    expect(salvaged).toBe(true)
  })

  it('does not leak raw JSON into reply on truncation', () => {
    const raw = `{"text":"Great spots nearby.","ref`
    const { reply } = parseChatResponse(raw, SLUGS)
    expect(reply).not.toMatch(/\{"text"/)
    expect(reply).toBe('Great spots nearby.')
  })

  it('handles truncation mid-refs array', () => {
    const raw = `{"text":"Two good options.","refs":[{"slug":"spinatos-pizza","name":"Spinato`
    const { reply, refs, salvaged } = parseChatResponse(raw, SLUGS)
    // Salvage should extract the text before the truncated refs
    expect(reply).toBe('Two good options.')
    expect(refs).toHaveLength(0)
    expect(salvaged).toBe(true)
  })

  it("decodes JSON escape sequences in salvaged text", () => {
    // Model may emit \" inside the text value.
    const raw = `{"text":"It\\'s a \\"good\\" spot.","ref`
    // Build a raw string with actual JSON escaping
    const raw2 = '{"text":"It\'s a \\"good\\" spot.","ref'
    const { reply } = parseChatResponse(raw2, SLUGS)
    expect(reply).toBe(`It's a "good" spot.`)
  })
})

// ── Total miss ────────────────────────────────────────────────────────────────

describe('parseChatResponse — total miss (non-JSON)', () => {
  it('returns friendly message, not raw text', () => {
    const raw = 'This is not JSON at all'
    const { reply, refs, salvaged } = parseChatResponse(raw, SLUGS)
    expect(reply).not.toMatch(/\{/)  // no raw JSON braces
    expect(reply).toContain('try asking again')
    expect(refs).toHaveLength(0)
    expect(salvaged).toBe(true)
  })

  it('returns friendly message for empty input', () => {
    const { reply, salvaged } = parseChatResponse('', SLUGS)
    expect(salvaged).toBe(true)
    expect(reply).toBeTruthy()
    expect(reply).not.toMatch(/\{/)
  })
})
