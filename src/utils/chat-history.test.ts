import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// ESM-safe __dirname equivalent (vitest runs in Node ESM context)
const __dirname = dirname(fileURLToPath(import.meta.url))
import {
  sanitizeHistory,
  sanitizeStoredMessage,
  buildHistoryForSend,
  buildChatRequestBody,
  HISTORY_CAP,
  type StoredMessage,
} from './chat-history'

// ── sanitizeHistory ───────────────────────────────────────────────────────────

describe('sanitizeHistory', () => {
  it('returns [] for non-array input', () => {
    expect(sanitizeHistory(null)).toEqual([])
    expect(sanitizeHistory(undefined)).toEqual([])
    expect(sanitizeHistory('string')).toEqual([])
    expect(sanitizeHistory(42)).toEqual([])
    expect(sanitizeHistory({})).toEqual([])
  })

  it('returns [] for empty array', () => {
    expect(sanitizeHistory([])).toEqual([])
  })

  it('passes through a valid alternating sequence', () => {
    const input = [
      { role: 'user', content: 'Where should I eat?' },
      { role: 'assistant', content: 'Try Spinato\'s Pizza.' },
    ]
    expect(sanitizeHistory(input)).toEqual(input)
  })

  it('caps at HISTORY_CAP turns (keeps last N)', () => {
    const turns = Array.from({ length: HISTORY_CAP + 4 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `turn ${i}`,
    }))
    const result = sanitizeHistory(turns)
    expect(result.length).toBeLessThanOrEqual(HISTORY_CAP)
    // Should be the last HISTORY_CAP (minus any dropped to fix alternation)
    const last = turns.slice(-HISTORY_CAP)
    expect(result.length).toBe(last.length)
  })

  it('drops leading assistant turns (Anthropic API requires user first)', () => {
    const input = [
      { role: 'assistant', content: 'I am the assistant.' },
      { role: 'user', content: 'What about coffee?' },
    ]
    const result = sanitizeHistory(input)
    expect(result[0].role).toBe('user')
    expect(result).toHaveLength(1)
  })

  it('drops consecutive same-role turns', () => {
    const input = [
      { role: 'user', content: 'First question?' },
      { role: 'user', content: 'Second question?' },
      { role: 'assistant', content: 'Answer.' },
    ]
    const result = sanitizeHistory(input)
    // Leading user is kept; second consecutive user is dropped
    expect(result).toEqual([
      { role: 'user', content: 'First question?' },
      { role: 'assistant', content: 'Answer.' },
    ])
  })

  it('truncates content to 2000 chars', () => {
    const longContent = 'x'.repeat(3000)
    const result = sanitizeHistory([{ role: 'user', content: longContent }])
    expect(result[0].content.length).toBe(2000)
  })

  it('filters items with invalid role', () => {
    const input = [
      { role: 'system', content: 'ignore me' },
      { role: 'user', content: 'valid' },
    ]
    const result = sanitizeHistory(input)
    expect(result).toHaveLength(1)
    expect(result[0].content).toBe('valid')
  })

  it('filters items with non-string content', () => {
    const input = [
      { role: 'user', content: 42 },
      { role: 'user', content: 'valid message' },
    ]
    const result = sanitizeHistory(input)
    expect(result).toHaveLength(1)
    expect(result[0].content).toBe('valid message')
  })

  it('multi-turn context passes through cleanly', () => {
    // Simulates the actual bug: "can you repeat that?" as turn 2
    const input = [
      { role: 'user', content: 'Where should I eat?' },
      { role: 'assistant', content: 'Try Spinato\'s Pizza — great pies, solid happy hour.' },
    ]
    const result = sanitizeHistory(input)
    expect(result).toHaveLength(2)
    expect(result[1].content).toContain('Spinato')
  })
})

// ── sanitizeStoredMessage ─────────────────────────────────────────────────────

describe('sanitizeStoredMessage', () => {
  it('passes through a clean user message unchanged', () => {
    const msg: StoredMessage = { role: 'user', text: 'Where should I eat?' }
    expect(sanitizeStoredMessage(msg)).toEqual(msg)
  })

  it('passes through a clean assistant message unchanged', () => {
    const msg: StoredMessage = {
      role: 'assistant',
      text: 'Try Spinato\'s Pizza.',
      refs: [{ slug: 'spinatos-pizza', name: "Spinato's Pizza" }],
    }
    expect(sanitizeStoredMessage(msg)).toEqual(msg)
  })

  it('extracts text from a raw JSON assistant bubble', () => {
    // Simulates pre-ee917ca stored message
    const msg: StoredMessage = {
      role: 'assistant',
      text: JSON.stringify({
        text: 'Depends on what you\'re after, but Spinato\'s is a good call.',
        refs: [{ slug: 'spinatos-pizza', name: "Spinato's Pizza" }],
      }),
    }
    const result = sanitizeStoredMessage(msg)
    expect(result.text).toBe("Depends on what you're after, but Spinato's is a good call.")
    expect(result.refs).toHaveLength(1)
    expect(result.refs![0].slug).toBe('spinatos-pizza')
  })

  it('salvages text from a truncated JSON assistant bubble', () => {
    // Exact shape from the originator's bug screenshot
    const msg: StoredMessage = {
      role: 'assistant',
      text: '{"text":"Depends on what you\'re after ...","ref',
    }
    const result = sanitizeStoredMessage(msg)
    expect(result.text).toBe("Depends on what you're after ...")
    expect(result.text).not.toMatch(/^\{"text"/)
  })

  it('handles truncated JSON mid-refs array', () => {
    const msg: StoredMessage = {
      role: 'assistant',
      text: '{"text":"Two good options.","refs":[{"slug":"spinatos-pizza","name":"Spinato',
    }
    const result = sanitizeStoredMessage(msg)
    expect(result.text).toBe('Two good options.')
  })

  it('does not modify message if text does not look like JSON', () => {
    const msg: StoredMessage = {
      role: 'assistant',
      text: 'Plain text without JSON.',
    }
    expect(sanitizeStoredMessage(msg)).toEqual(msg)
  })
})

// ── buildHistoryForSend ───────────────────────────────────────────────────────

describe('buildHistoryForSend', () => {
  it('returns [] for empty messages', () => {
    expect(buildHistoryForSend([])).toEqual([])
  })

  it('maps messages to {role, content} pairs', () => {
    const msgs: StoredMessage[] = [
      { role: 'user', text: 'Hello?' },
      { role: 'assistant', text: 'Hi there!', refs: [] },
    ]
    expect(buildHistoryForSend(msgs)).toEqual([
      { role: 'user', content: 'Hello?' },
      { role: 'assistant', content: 'Hi there!' },
    ])
  })

  it('caps at HISTORY_CAP turns (keeps last N)', () => {
    const msgs: StoredMessage[] = Array.from({ length: HISTORY_CAP + 2 }, (_, i) => ({
      role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
      text: `message ${i}`,
    }))
    const result = buildHistoryForSend(msgs)
    expect(result).toHaveLength(HISTORY_CAP)
    expect(result[0].content).toBe(`message ${msgs.length - HISTORY_CAP}`)
  })

  it('uses the message text (not refs) as content', () => {
    const msgs: StoredMessage[] = [
      {
        role: 'assistant',
        text: 'Plain reply text.',
        refs: [{ slug: 'some-place', name: 'Some Place' }],
      },
    ]
    const result = buildHistoryForSend(msgs)
    expect(result[0].content).toBe('Plain reply text.')
  })
})

// ── buildChatRequestBody ──────────────────────────────────────────────────────

describe('buildChatRequestBody', () => {
  it('always includes a history field', () => {
    const body = buildChatRequestBody({ text: 'hello', messages: [], sessionId: null })
    expect(body).toHaveProperty('history')
    expect(Array.isArray(body.history)).toBe(true)
  })

  it('populates history from prior messages', () => {
    const messages: StoredMessage[] = [
      { role: 'user',      text: 'Where should I eat?' },
      { role: 'assistant', text: "Try Spinato's." },
    ]
    const body = buildChatRequestBody({ text: 'What else?', messages, sessionId: 'sid-1' })
    expect(body.history).toHaveLength(2)
    expect(body.history[0]).toEqual({ role: 'user',      content: 'Where should I eat?' })
    expect(body.history[1]).toEqual({ role: 'assistant', content: "Try Spinato's." })
  })

  it('sets is_first_message=true when no prior messages', () => {
    const body = buildChatRequestBody({ text: 'First', messages: [], sessionId: null })
    expect(body.is_first_message).toBe(true)
    expect(body.history).toEqual([])
  })

  it('sets is_first_message=false when prior messages exist', () => {
    const messages: StoredMessage[] = [{ role: 'user', text: 'Earlier' }]
    const body = buildChatRequestBody({ text: 'Now', messages, sessionId: null })
    expect(body.is_first_message).toBe(false)
  })

  it('passes session_id through', () => {
    const body = buildChatRequestBody({ text: 'Hi', messages: [], sessionId: 'my-session' })
    expect(body.session_id).toBe('my-session')
  })
})

// ── POST /api/chat caller contract ───────────────────────────────────────────
//
// Every surface that calls POST /api/chat MUST use buildChatRequestBody so the
// history field is never omitted. This test fails if either known caller is
// rewritten to hand-roll the body object without using the shared helper.
//
// If you add a new caller, add its path to CHAT_CALLERS below.

// The call site was centralised into lib/useChatState.ts so both
// ask.tsx and Chat.tsx go through the hook. The contract test now
// checks the hook (the single implementation) and verifies the two
// surfaces use the hook rather than hand-rolling the body themselves.
const CHAT_HOOK = resolve(__dirname, '../lib/useChatState.ts')
const CHAT_SURFACES = [
  resolve(__dirname, '../routes/ask.tsx'),
  resolve(__dirname, '../components/Chat.tsx'),
]

describe('POST /api/chat caller contract', () => {
  it('useChatState uses buildChatRequestBody (never hand-rolls the body)', () => {
    const src = readFileSync(CHAT_HOOK, 'utf-8')
    expect(src, 'lib/useChatState.ts: must call buildChatRequestBody').toContain('buildChatRequestBody')
  })

  it('every surface delegates to useChatState (not hand-rolling the body)', () => {
    for (const file of CHAT_SURFACES) {
      const src = readFileSync(file, 'utf-8')
      expect(
        src,
        `${file.split('/').slice(-2).join('/')}: must use useChatState hook`,
      ).toContain('useChatState')
    }
  })
})
