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
  const key     = `${KV_MONTHLY_COST}:${monthKey()}`
  const current = await getMonthlyCost(kv)
  // TTL 60 days so old months expire
  await kv.put(key, String(current + amount), { expirationTtl: 60 * 24 * 3600 })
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
  const key     = `${KV_SESSION_PREFIX}${sessionId}`
  const current = await getSessionCost(kv, sessionId)
  // 30-day session TTL
  await kv.put(key, String(current + amount), { expirationTtl: 30 * 24 * 3600 })
}

// ── Rate limiting ─────────────────────────────────────────────────────────────

/** Returns true if rate-limited (more than 10 messages in 10 minutes). */
export async function isRateLimited(
  kv: KVNamespace,
  ip: string,
  prefix: string = KV_RATELIMIT_PREFIX,
  limit = 10,
): Promise<boolean> {
  const key   = `${prefix}${ip}`
  const val   = await kv.get(key)
  const count = val ? parseInt(val, 10) : 0
  if (count >= limit) return true
  // Increment. Only set expirationTtl on the first touch so the 600 s
  // window is fixed at that moment and cannot be reset by subsequent
  // writes. Without this guard a user spacing messages >600 s apart
  // would have the counter expire and reset to 0, bypassing the cap.
  const opts = count === 0 ? { expirationTtl: 600 } : undefined
  await kv.put(key, String(count + 1), opts)
  return false
}

// ── Session helpers ───────────────────────────────────────────────────────────

/** Extract session ID from cookies, or fall back to request body field. */
export function extractSessionId(
  cookieHeader: string | null,
  bodySessionId?: string,
): string | null {
  if (cookieHeader) {
    const match = cookieHeader.match(/(?:^|;\s*)pl_session=([^;]+)/)
    if (match) return match[1]
  }
  return bodySessionId ?? null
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
