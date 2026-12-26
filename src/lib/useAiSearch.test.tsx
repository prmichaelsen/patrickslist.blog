/** A reply for an earlier query must not replace the current one's. */
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { useAiSearch } from './useAiSearch'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('useAiSearch', () => {
  it('ignores a late reply for an earlier query', async () => {
    vi.useFakeTimers()
    const reply = new Map<string, () => void>()
    vi.stubGlobal('fetch', (_url: string, init: { body: string }) => new Promise(resolve => {
      const { query } = JSON.parse(init.body) as { query: string }
      reply.set(query, () => resolve(Response.json({ recs: [{ slug: query, name: query, reason: '' }] })))
    }))

    const box = {} as { state: ReturnType<typeof useAiSearch> }
    function Probe({ q }: { q: string }) {
      // eslint-disable-next-line react-hooks/immutability
      box.state = useAiSearch(q)
      return null
    }
    const root = createRoot(document.createElement('div'))
    const search = async (q: string) => {
      act(() => root.render(<Probe q={q} />))
      await act(() => vi.advanceTimersByTimeAsync(1000))
    }

    await search('tacos')
    await search('coffee')
    await act(async () => { reply.get('coffee')!() })
    await act(async () => { reply.get('tacos')!() })

    expect(box.state.aiRecs.map(r => r.slug)).toEqual(['coffee'])
    act(() => root.unmount())
  })
})
