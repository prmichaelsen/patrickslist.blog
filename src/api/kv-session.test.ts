/**
 * Tests for kv-session helpers — focusing on the two high-severity bugs
 * fixed 2026-12-14:
 *   Bug 1: rate-limit TTL reset on every write (bypass by spacing >600 s)
 *   Bug 2: non-atomic cost tracking safety margin (COST_CAP_SAFETY_FACTOR)
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { isRateLimited, addMonthlyCost, addSessionCost, getMonthlyCost } from './kv-session'
import { COST_CAP_SAFETY_FACTOR } from './constants'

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

// ── Bug 2: COST_CAP_SAFETY_FACTOR is 0.9 ────────────────────────────────────

describe('COST_CAP_SAFETY_FACTOR', () => {
  it('is 0.9', () => {
    expect(COST_CAP_SAFETY_FACTOR).toBe(0.9)
  })

  it('enforced cap for $50 monthly target is $45', () => {
    const DEFAULT_MONTHLY_CAP = 50.0
    const enforced = DEFAULT_MONTHLY_CAP * COST_CAP_SAFETY_FACTOR
    expect(enforced).toBeCloseTo(45.0)
  })

  it('monthly spend at $45 triggers cap (>= enforced $45)', () => {
    const cap = 50.0 * COST_CAP_SAFETY_FACTOR // 45
    expect(45.0 >= cap).toBe(true)
  })

  it('monthly spend at $44.99 does not trigger cap', () => {
    const cap = 50.0 * COST_CAP_SAFETY_FACTOR // 45
    expect(44.99 >= cap).toBe(false)
  })
})

// ── addMonthlyCost / getMonthlyCost round-trip ────────────────────────────────

describe('addMonthlyCost + getMonthlyCost', () => {
  it('starts at 0 for a fresh month', async () => {
    const kv = makeKv()
    expect(await getMonthlyCost(kv)).toBe(0)
  })

  it('accumulates correctly over sequential calls', async () => {
    const kv = makeKv()
    await addMonthlyCost(kv, 0.001)
    await addMonthlyCost(kv, 0.002)
    const total = await getMonthlyCost(kv)
    expect(total).toBeCloseTo(0.003)
  })
})

// ── Cost writes are best effort ───────────────────────────────────────────────

describe('cost writes do not throw when KV refuses a put', () => {
  it('addMonthlyCost and addSessionCost swallow a KV write error', async () => {
    const kv = makeKv()
    kv.put = async () => { throw new Error('KV PUT failed: 429 Too Many Requests') }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(addMonthlyCost(kv, 0.001)).resolves.toBeUndefined()
    await expect(addSessionCost(kv, 'abc', 0.001)).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })
})
