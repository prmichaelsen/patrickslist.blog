/** Shared constants for all /api/* handlers. */

export const GATEWAY_BASE = 'https://gateway.reflecttech.ai'
export const AI_MODEL     = 'claude-haiku-5-5'

// KV key prefixes
export const KV_SESSION_REGISTRY_PREFIX = 'chat:sid:'
export const KV_RATELIMIT_PREFIX = 'chat:rl:'
// Search AI cache: search:v1:<normalizedQuery> → JSON AiRec[]
export const KV_SEARCH_PREFIX = 'search:v1:'
// Per-IP limit on uncached AI searches: SEARCH_RL_LIMIT per 10 minutes
export const KV_SEARCH_RL_PREFIX = 'search:rl:'
export const SEARCH_RL_LIMIT    = 20
export const KV_SEARCH_TTL_S  = 24 * 3600 // 24h

// Turnstile verify endpoint
export const TURNSTILE_VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

// Cost constants (Haiku 5.5 pricing per 1M tokens)
export const COST_PER_INPUT_MTOK  = 0.10  // $0.10 / 1M input tokens
export const COST_PER_OUTPUT_MTOK = 0.50  // $0.50 / 1M output tokens
export const DEFAULT_MONTHLY_CAP  = 50.0  // $50 / month owner target
export const SESSION_CAP          = 1.0   // $1 per anonymous session

/**
 * The monthly cap is enforced at 90 % of the configured value. Calls that are
 * already in flight when the counter reaches the limit are still paid for, and
 * the margin keeps actual spend at or below the owner's target.
 */
export const COST_CAP_SAFETY_FACTOR = 0.9
