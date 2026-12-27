/**
 * Tests for kv-session helpers: the fixed-window rate limit must keep its
 * expiry on every write (bug fixed 2026-12-14). Spend counters are tested in
 * spend-guard.test.ts.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { isRateLimited } from './kv-session'

// ── Minimal KV mock ───────────────────────────────────────────────────────────

type PutOptions = { expirationTtl?: number; expiration?: number }
interface KvCall { key: string; value: string; opts?: PutOptions }

function makeKv(initial: Record<string, string> = {}): KVNamespace & { calls: KvCall[] } {
  const store = { ...initial }
  const calls: KvCall[] = []
  return {
    calls,
    async get(key: string) { return store[key] ?? null },
    async put(key: string, value: string, opts?: PutOptions) {
      store[key] = value
      calls.push({ key, value, opts })
    },
    async delete(key: string) { delete store[key] },
    async list() { return { keys: [], list_complete: true, cursor: '' } },
    async getWithMetadata() { return { value: null, metadata: null } },
  } as unknown as KVNamespace & { calls: KvCall[] }
}

// ── Bug 1: Rate-limit TTL must only be set on first touch ─────────────────────

const NOW_S = 1_800_000_000
const FUTURE = NOW_S + 300

describe('isRateLimited — fixed window that always carries its expiry', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW_S * 1000) })
  afterEach(() => { vi.useRealTimers() })

  it('opens a 600 s window on the first request', async () => {
    const kv = makeKv()
    expect(await isRateLimited(kv, '1.2.3.4')).toBe(false)
    expect(kv.calls).toHaveLength(1)
    expect(kv.calls[0].value).toBe(`1@${NOW_S + 600}`)
    expect(kv.calls[0].opts).toEqual({ expiration: NOW_S + 600 })
  })

  it('keeps the same window end on later writes and never drops the expiration', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': `3@${FUTURE}` })
    expect(await isRateLimited(kv, '1.2.3.4')).toBe(false)
    expect(kv.calls[0].value).toBe(`4@${FUTURE}`)
    expect(kv.calls[0].opts).toEqual({ expiration: FUTURE })
  })

  it('every write in a run of 10 carries an expiration (a put without one makes the key permanent)', async () => {
    const kv = makeKv()
    for (let i = 0; i < 10; i++) expect(await isRateLimited(kv, '5.5.5.5')).toBe(false)
    expect(await isRateLimited(kv, '5.5.5.5')).toBe(true)
    expect(kv.calls).toHaveLength(10)
    for (const c of kv.calls) expect(c.opts?.expiration).toBe(NOW_S + 600)
  })

  it('returns true at the cap without writing', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': `10@${FUTURE}` })
    expect(await isRateLimited(kv, '1.2.3.4')).toBe(true)
    expect(kv.calls).toHaveLength(0)
  })

  it('returns true above the cap', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': `15@${FUTURE}` })
    expect(await isRateLimited(kv, '1.2.3.4')).toBe(true)
    expect(kv.calls).toHaveLength(0)
  })

  it('a window whose end has passed starts a new one', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': `10@${NOW_S - 5}` })
    expect(await isRateLimited(kv, '1.2.3.4')).toBe(false)
    expect(kv.calls[0].value).toBe(`1@${NOW_S + 600}`)
  })

  it('a legacy plain count with no expiry (left behind by the old code) is treated as expired', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': '10' })
    expect(await isRateLimited(kv, '1.2.3.4')).toBe(false)
    expect(kv.calls[0].value).toBe(`1@${NOW_S + 600}`)
  })

  it('asks KV for an expiration at least 60 s ahead when the window is nearly over', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': `2@${NOW_S + 10}` })
    await isRateLimited(kv, '1.2.3.4')
    expect(kv.calls[0].opts).toEqual({ expiration: NOW_S + 60 })
  })
})
