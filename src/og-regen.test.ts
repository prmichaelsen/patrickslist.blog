/** handleOgRegen auth: it deletes any KV key named in the body, so the gate matters. */

import { describe, it, expect } from 'vitest'
import { handleOgRegen } from './og-handler'
import { makeKv } from './api/test-helpers'

function run(auth: string | null, body: string, writeToken: string | undefined = 'secret') {
  const KV = makeKv({ 'og:v2:r:x:1': 'png' })
  const env = { KV, WRITE_TOKEN: writeToken } as unknown as Env
  const headers: Record<string, string> = {}
  if (auth !== null) headers.Authorization = auth
  const req = new Request('https://patrickslist.blog/api/admin/og-regen', { method: 'POST', headers, body })
  return handleOgRegen(req, env).then(res => ({ res, KV }))
}

describe('handleOgRegen', () => {
  it('401 with no Authorization header', async () => {
    const { res, KV } = await run(null, '{"key":"og:v2:r:x:1"}')
    expect(res.status).toBe(401)
    expect(KV.deleted).toEqual([])
  })
  it('401 with a wrong token', async () => {
    const { res, KV } = await run('Bearer nope', '{"key":"og:v2:r:x:1"}')
    expect(res.status).toBe(401)
    expect(KV.deleted).toEqual([])
  })
  it('401 when WRITE_TOKEN is unset, even for "Bearer undefined"', async () => {
    const { res, KV } = await run('Bearer undefined', '{"key":"og:v2:r:x:1"}', undefined)
    expect(res.status).toBe(401)
    expect(KV.deleted).toEqual([])
  })
  it('400 on invalid JSON and on a missing or non-string key', async () => {
    expect((await run('Bearer secret', '{bad')).res.status).toBe(400)
    expect((await run('Bearer secret', '{}')).res.status).toBe(400)
    expect((await run('Bearer secret', '{"key":5}')).res.status).toBe(400)
  })
  it('deletes the named key with the right token', async () => {
    const { res, KV } = await run('Bearer secret', '{"key":"og:v2:r:x:1"}')
    expect(res.status).toBe(200)
    expect(KV.deleted).toEqual(['og:v2:r:x:1'])
  })
})

describe('handleOgRegen key prefix', () => {
  it('refuses to delete a key outside og:', async () => {
    const { res, KV } = await run('Bearer secret', '{"key":"cost:2026-12"}')
    expect(res.status).toBe(400)
    expect(KV.deleted).toEqual([])
  })
})
