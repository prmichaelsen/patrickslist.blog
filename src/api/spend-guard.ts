/**
 * AI gateway spend: the counters and the monthly cap shared by every endpoint
 * that calls the gateway.
 */

import { DEFAULT_MONTHLY_CAP, COST_CAP_SAFETY_FACTOR } from './constants'

/** Counter key for the current calendar month (UTC): "month:2026-12". */
export function monthSpendKey(): string {
  return `month:${new Date().toISOString().slice(0, 7)}`
}

export function sessionSpendKey(sessionId: string): string {
  return `session:${sessionId}`
}

export async function getSpend(db: D1Database, key: string): Promise<number> {
  const row = await db.prepare('SELECT usd FROM ai_spend WHERE key = ?1').bind(key).first<{ usd: number }>()
  return row?.usd ?? 0
}

/**
 * Add to a counter in one statement, so overlapping calls cannot overwrite each
 * other. A failed write is logged and dropped: the gateway call is already paid
 * for, so it must not turn into a 500 that loses the visitor's reply.
 */
export async function addSpend(db: D1Database, key: string, usd: number): Promise<void> {
  try {
    await db
      .prepare(
        'INSERT INTO ai_spend (key, usd, updated_at) VALUES (?1, ?2, ?3) ' +
        'ON CONFLICT(key) DO UPDATE SET usd = usd + excluded.usd, updated_at = excluded.updated_at',
      )
      .bind(key, usd, Math.floor(Date.now() / 1000))
      .run()
  } catch (err) {
    console.warn('addSpend: dropped increment', key, err)
  }
}

/**
 * The configured cap in USD. An unset, empty or unreadable value means the
 * default: NaN would make every comparison false and the cap would never trip.
 */
export function monthlyCapUsd(raw: string | undefined): number {
  const cap = parseFloat(raw ?? '')
  return Number.isFinite(cap) && cap >= 0 ? cap : DEFAULT_MONTHLY_CAP
}

/** This month's spend so far, and whether it has reached the cap. */
export async function checkMonthlyBudget(env: Env): Promise<{ exceeded: boolean; monthlyCost: number }> {
  const limit       = monthlyCapUsd(env.MONTHLY_SPEND_CAP_USD) * COST_CAP_SAFETY_FACTOR
  const monthlyCost = await getSpend(env.DB, monthSpendKey())
  return { exceeded: monthlyCost >= limit, monthlyCost }
}
