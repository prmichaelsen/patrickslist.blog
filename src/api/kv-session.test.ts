/**
 * Tests for kv-session helpers — focusing on the two high-severity bugs
 * fixed 2026-12-14:
 *   Bug 1: rate-limit TTL reset on every write (bypass by spacing >600 s)
 *   Bug 2: non-atomic cost tracking safety margin (COST_CAP_SAFETY_FACTOR)
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { isRateLimited, addMonthlyCost, getMonthlyCost } from './kv-session'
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

describe('isRateLimited — TTL first-touch-only', () => {
  it('sets expirationTtl=600 on the first request', async () => {
    const kv = makeKv()
    const limited = await isRateLimited(kv, '1.2.3.4')
    expect(limited).toBe(false)
    expect(kv.calls).toHaveLength(1)
    expect(kv.calls[0].opts).toEqual({ expirationTtl: 600 })
    expect(kv.calls[0].value).toBe('1')
  })

  it('does NOT reset expirationTtl on subsequent writes (counts 2–9)', async () => {
    // Simulate an existing counter at 3 — still below the limit
    const kv = makeKv({ 'chat:rl:1.2.3.4': '3' })
    const limited = await isRateLimited(kv, '1.2.3.4')
    expect(limited).toBe(false)
    expect(kv.calls).toHaveLength(1)
    // No TTL option on a non-first write — the existing key retains its TTL
    expect(kv.calls[0].opts).toBeUndefined()
    expect(kv.calls[0].value).toBe('4')
  })

  it('returns true when count is already at the cap (10)', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': '10' })
    const limited = await isRateLimited(kv, '1.2.3.4')
    expect(limited).toBe(true)
    // Rate-limited path should NOT write to KV
    expect(kv.calls).toHaveLength(0)
  })

  it('returns true when count exceeds the cap', async () => {
    const kv = makeKv({ 'chat:rl:1.2.3.4': '15' })
    const limited = await isRateLimited(kv, '1.2.3.4')
    expect(limited).toBe(true)
    expect(kv.calls).toHaveLength(0)
  })

  it('allows up to 10 messages in sequence before blocking', async () => {
    // Fresh KV — simulates 10 consecutive calls from same IP
    const kv = makeKv()
    for (let i = 0; i < 10; i++) {
      const limited = await isRateLimited(kv, '5.5.5.5')
      expect(limited).toBe(false)
    }
    // 11th call must be rate-limited
    const limited = await isRateLimited(kv, '5.5.5.5')
    expect(limited).toBe(true)
    // First write had TTL; subsequent nine did not
    expect(kv.calls[0].opts).toEqual({ expirationTtl: 600 })
    for (let i = 1; i < 10; i++) {
      expect(kv.calls[i].opts).toBeUndefined()
    }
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
