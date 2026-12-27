/**
 * Shared fakes for handler tests: an in-memory KV and D1, and a gateway fetch stub.
 * Not imported by production code.
 */

import { vi } from 'vitest'

export type PutOptions = { expirationTtl?: number }

export function makeKv(initial: Record<string, string> = {}) {
  const store: Record<string, string> = { ...initial }
  const puts: Array<{ key: string; value: string; opts?: PutOptions }> = []
  const deleted: string[] = []
  const kv = {
    store, puts, deleted,
    async get(key: string) { return store[key] ?? null },
    async put(key: string, value: string, opts?: PutOptions) {
      store[key] = value
      puts.push({ key, value, opts })
    },
    async delete(key: string) { deleted.push(key); delete store[key] },
  }
  return kv as unknown as KVNamespace & typeof kv
}

export function gatewayReply(
  text: string,
  opts: { stop?: string; input?: number; output?: number } = {},
) {
  return new Response(JSON.stringify({
    content: [{ type: 'text', text }],
    usage: { input_tokens: opts.input ?? 1000, output_tokens: opts.output ?? 200 },
    stop_reason: opts.stop ?? 'end_turn',
  }), { status: 200 })
}

export function stubFetch(res: Response | Error) {
  const fn = vi.fn(async () => { if (res instanceof Error) throw res; return res })
  vi.stubGlobal('fetch', fn)
  return fn
}

/**
 * D1 stub: prepare().all() yields the given rows (listAllForChat), and the
 * ai_spend statements read and add to the `spend` map. The real SQL is run
 * against SQLite in spend-guard.test.ts.
 */
export function makeDb(rows: Array<Record<string, unknown>> = [], initialSpend: Record<string, number> = {}) {
  const spend: Record<string, number> = { ...initialSpend }
  const prepare = (sql: string) => {
    let args: unknown[] = []
    const stmt = {
      bind: (...a: unknown[]) => { args = a; return stmt },
      all: async () => ({ results: rows }),
      first: async () => {
        const key = args[0] as string
        return sql.includes('ai_spend') && key in spend ? { usd: spend[key] } : null
      },
      run: async () => {
        const [key, usd] = args as [string, number]
        if (sql.includes('INSERT INTO ai_spend')) spend[key] = (spend[key] ?? 0) + usd
        return {}
      },
    }
    return stmt
  }
  return { spend, prepare } as unknown as D1Database & { spend: Record<string, number> }
}
