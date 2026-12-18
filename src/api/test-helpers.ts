/**
 * Shared fakes for handler tests: an in-memory KV and a gateway fetch stub.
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

/** D1 stub whose prepare().all() yields the given rows (listAllForChat). */
export function makeDb(rows: Array<Record<string, unknown>>) {
  const stmt = {
    bind: () => stmt,
    all: async () => ({ results: rows }),
    first: async () => null,
  }
  return { prepare: () => stmt } as unknown as D1Database
}
