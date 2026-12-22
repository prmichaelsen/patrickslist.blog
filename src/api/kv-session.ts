/**
 * KV helpers and session management for patrickslist API handlers.
 *
 * Covers: monthly cost tracking, per-session cost tracking,
 * per-IP rate limiting, session ID extraction/generation, and
 * session cookie construction.
 */

import {
  KV_MONTHLY_COST,
  KV_SESSION_PREFIX,
  KV_SESSION_REGISTRY_PREFIX,
  KV_RATELIMIT_PREFIX,
} from './constants'

// ── Monthly cost tracking ─────────────────────────────────────────────────────

/** Current calendar month key: "2026-12" */
function monthKey(): string {
  return new Date().toISOString().slice(0, 7)
}

export async function getMonthlyCost(kv: KVNamespace): Promise<number> {
  const val = await kv.get(`${KV_MONTHLY_COST}:${monthKey()}`)
  return val ? parseFloat(val) : 0
}

export async function addMonthlyCost(kv: KVNamespace, amount: number): Promise<void> {
  const key = `${KV_MONTHLY_COST}:${monthKey()}`
  // Best effort: KV refuses a second write to one key within a second, and
  // the gateway call is already paid for, so a dropped increment must not
  // turn into a 500 that loses the visitor's reply. The 90% safety factor on
  // the cap absorbs a missed increment.
  try {
    const current = await getMonthlyCost(kv)
    // TTL 60 days so old months expire
    await kv.put(key, String(current + amount), { expirationTtl: 60 * 24 * 3600 })
  } catch (err) {
    console.warn('addMonthlyCost: dropped increment', err)
  }
}

// ── Per-session cost tracking ─────────────────────────────────────────────────

export async function getSessionCost(kv: KVNamespace, sessionId: string): Promise<number> {
  const val = await kv.get(`${KV_SESSION_PREFIX}${sessionId}`)
  return val ? parseFloat(val) : 0
}

export async function addSessionCost(
  kv: KVNamespace,
  sessionId: string,
  amount: number,
): Promise<void> {
  const key = `${KV_SESSION_PREFIX}${sessionId}`
  try {
    const current = await getSessionCost(kv, sessionId)
    // 30-day session TTL
    await kv.put(key, String(current + amount), { expirationTtl: 30 * 24 * 3600 })
  } catch (err) {
    console.warn('addSessionCost: dropped increment', err)
  }
}

// ── Rate limiting ─────────────────────────────────────────────────────────────

/** Fixed window length for the per-IP counters, in seconds. */
const RL_WINDOW_S = 600

/**
 * Parse a counter value of the form "<count>@<expiresAtEpochSeconds>".
 * A missing key, a malformed value, or a plain legacy count (no expiry
 * recorded) is a closed window: the count is 0.
 */
function parseCounter(val: string | null, nowS: number): { count: number; expiresAt: number } {
  if (val) {
    const m = /^(\d+)@(\d+)$/.exec(val)
    if (m && parseInt(m[2], 10) > nowS) return { count: parseInt(m[1], 10), expiresAt: parseInt(m[2], 10) }
  }
  return { count: 0, expiresAt: 0 }
}

/**
 * Returns true if rate-limited (more than `limit` messages in a fixed
 * 10-minute window).
 *
 * The window end is stored in the value and every write passes it as an
 * absolute `expiration`. A KV put replaces the whole entry, so a put with no
 * expiration option drops the key's existing TTL; before this, the second
 * message made the counter permanent and the IP stayed blocked for good.
 */
export async function isRateLimited(
  kv: KVNamespace,
  ip: string,
  prefix: string = KV_RATELIMIT_PREFIX,
  limit = 10,
): Promise<boolean> {
  const key   = `${prefix}${ip}`
  const nowS  = Math.floor(Date.now() / 1000)
  const { count, expiresAt } = parseCounter(await kv.get(key), nowS)
  if (count >= limit) return true
  const windowEnd = expiresAt || nowS + RL_WINDOW_S
  // KV rejects an expiration less than 60 s ahead.
  await kv.put(key, `${count + 1}@${windowEnd}`, { expiration: Math.max(windowEnd, nowS + 60) })
  return false
}

// ── Session helpers ───────────────────────────────────────────────────────────

const SESSION_ID_RE = /^[0-9a-f]{32}$/

/**
 * Extract the session ID from the pl_session cookie. The request body is
 * never a source: a client-chosen ID would let a caller mint a fresh
 * session (and a fresh spend cap) on every request.
 */
export function extractSessionId(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null
  const match = cookieHeader.match(/(?:^|;\s*)pl_session=([^;]+)/)
  return match && SESSION_ID_RE.test(match[1]) ? match[1] : null
}

/** True when the server issued this session (registered after the human check). */
export async function isKnownSession(kv: KVNamespace, sessionId: string): Promise<boolean> {
  return (await kv.get(`${KV_SESSION_REGISTRY_PREFIX}${sessionId}`)) !== null
}

/** Register a server-issued session. 30-day TTL, same as the session cookie. */
export async function registerSession(kv: KVNamespace, sessionId: string): Promise<void> {
  await kv.put(`${KV_SESSION_REGISTRY_PREFIX}${sessionId}`, '1', { expirationTtl: 30 * 24 * 3600 })
}

/** Generate a random session ID (32 hex chars). */
export function generateSessionId(): string {
  const arr = new Uint8Array(16)
  crypto.getRandomValues(arr)
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('')
}

/** Build Set-Cookie header for session ID (HttpOnly). */
export function sessionCookie(id: string, secure: boolean): string {
  return [
    `pl_session=${id}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=2592000', // 30 days
    secure ? 'Secure' : '',
  ].filter(Boolean).join('; ')
}

// ── Turnstile verification ────────────────────────────────────────────────────

import { TURNSTILE_VERIFY } from './constants'

export async function verifyTurnstile(
  token:  string,
  secret: string,
  ip:     string,
): Promise<boolean> {
  try {
    const res = await fetch(TURNSTILE_VERIFY, {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    new URLSearchParams({ secret, response: token, remoteip: ip }),
    })
    const data = await res.json() as { success: boolean }
    return data.success === true
  } catch {
    return false
  }
}
