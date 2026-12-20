/**
 * Pat's general outdoors answer: Hayden Butte first, then Hole in the Rock
 * said to be next to the Desert Botanical Garden (originator, 2026-12-20).
 * The model writes the answer, so the tests pin what we control: the
 * system prompt sent to the gateway states the order and the pairing.
 */

import { describe, it, expect, afterEach, vi } from 'vitest'
import { handleChat } from './chat'
import { outdoorsGuidance } from './outdoors-guidance'
import { makeKv, makeDb, gatewayReply } from './test-helpers'

const OUTDOORS_ROWS = [
  { id: '1', name: 'Desert Botanical Garden', slug: 'desert-botanical-garden', category: 'outdoors',
    excerpt: null, body_md: '', address: '1201 N Galvin Pkwy, Phoenix, AZ 85008', tags_csv: 'garden' },
  { id: '2', name: 'Hole in the Rock', slug: 'hole-in-the-rock', category: 'outdoors',
    excerpt: null, body_md: '', address: '625 N Galvin Pkwy, Phoenix, AZ 85008', tags_csv: 'hiking' },
  { id: '3', name: 'Hayden Butte (A Mountain)', slug: 'hayden-butte', category: 'outdoors',
    excerpt: null, body_md: '', address: 'S Mill Ave & W Stadium Dr, Tempe, AZ 85281', tags_csv: 'hiking' },
]
const ctx = {} as ExecutionContext

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('outdoorsGuidance', () => {
  it('is empty when a listing it names is missing', () => {
    expect(outdoorsGuidance(['hayden-butte', 'hole-in-the-rock'])).toBe('')
    expect(outdoorsGuidance([])).toBe('')
  })

  it('names Hayden Butte, then Hole in the Rock, then the Garden pairing', () => {
    const g = outdoorsGuidance(OUTDOORS_ROWS.map(r => r.slug))
    const hayden = g.indexOf('Hayden Butte')
    const hole = g.indexOf('Hole in the Rock')
    const garden = g.indexOf('Desert Botanical Garden')
    expect(hayden).toBeGreaterThan(-1)
    expect(hole).toBeGreaterThan(hayden)
    expect(garden).toBeGreaterThan(hole)
    expect(g).toContain('both in one day')
  })
})

describe('outdoors ask through handleChat', () => {
  it('test_outdoors_recommendation_order: the system prompt orders Hayden Butte, Hole in the Rock, Garden pairing', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const KV = makeKv({ 'chat:sid:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa': '1' })
    const env = { KV, DB: makeDb(OUTDOORS_ROWS), GATEWAY_TOKEN: 't', CHAT_ENABLED: '1' } as unknown as Env
    const f = vi.fn(async () => gatewayReply('{"text":"ok","refs":[]}'))
    vi.stubGlobal('fetch', f)
    const req = new Request('https://patrickslist.blog/api/chat', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': '9.9.9.9', Cookie: 'pl_session=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
      body: JSON.stringify({ message: 'what should I do outdoors?' }),
    })
    const res = await handleChat(req, env, ctx)
    expect(res.status).toBe(200)
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)
    const sys: string = sent.system
    const rules = sys.slice(sys.indexOf('Outdoors order'))
    expect(rules.indexOf('Hayden Butte')).toBeGreaterThan(-1)
    expect(rules.indexOf('Hole in the Rock')).toBeGreaterThan(rules.indexOf('Hayden Butte'))
    expect(rules).toContain('right next to the Desert Botanical Garden')
    expect(rules).toContain('slug desert-botanical-garden')
  })
})
