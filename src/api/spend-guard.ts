/** The monthly AI spend cap, shared by every endpoint that calls the gateway. */

import { getMonthlyCost } from './kv-session'
import { DEFAULT_MONTHLY_CAP, COST_CAP_SAFETY_FACTOR } from './constants'

/**
 * The configured cap in USD. An unset, empty or unreadable value means the
 * default: NaN would make every comparison false and the cap would never trip.
 */
export function monthlyCapUsd(raw: string | undefined): number {
  const cap = parseFloat(raw ?? '')
  return Number.isFinite(cap) && cap >= 0 ? cap : DEFAULT_MONTHLY_CAP
}

/**
 * This month's spend so far, and whether it has reached the cap. Enforced at
 * 90 % of the cap to absorb the KV read-then-write race.
 */
export async function checkMonthlyBudget(env: Env): Promise<{ exceeded: boolean; monthlyCost: number }> {
  const limit       = monthlyCapUsd(env.MONTHLY_SPEND_CAP_USD) * COST_CAP_SAFETY_FACTOR
  const monthlyCost = await getMonthlyCost(env.KV)
  return { exceeded: monthlyCost >= limit, monthlyCost }
}
