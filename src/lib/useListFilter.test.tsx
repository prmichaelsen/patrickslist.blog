/** The search box and the URL follow each other without losing text. */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import {
  RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter,
} from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseSearch, readListFilter, stringifySearch } from './list-filter'
import { useListFilter } from './useListFilter'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
const box = {} as { hook: ReturnType<typeof useListFilter> }

function Home() {
  // eslint-disable-next-line react-hooks/immutability
  box.hook = useListFilter()
  return null
}

async function open(url: string) {
  const rootRoute = createRootRoute()
  const home  = createRoute({ getParentRoute: () => rootRoute, path: '/', validateSearch: readListFilter, component: Home })
  const place = createRoute({ getParentRoute: () => rootRoute, path: '/place', component: () => null })
  const router = createRouter({
    routeTree: rootRoute.addChildren([home, place]),
    history:   createMemoryHistory({ initialEntries: [url] }),
    parseSearch, stringifySearch,
  })
  await router.load()
  await act(async () => { root.render(<RouterProvider router={router as never} />) })
  return router
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('scrollTo', () => {})
  root = createRoot(document.createElement('div'))
})
afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useListFilter', () => {
  it('starts from the URL', async () => {
    await open('/?q=pizza&category=food')
    expect([box.hook.q, box.hook.category]).toEqual(['pizza', 'food'])
  })

  it('writes one history entry after typing stops, and keeps the text', async () => {
    const router = await open('/')
    for (const q of ['p', 'pi', 'piz']) { act(() => box.hook.setQ(q)); await wait(100) }
    expect(router.history.location.href).toBe('/')
    await wait(400)
    expect(router.history.location.href).toBe('/?q=piz')
    expect(router.history.length).toBe(1)
    expect(box.hook.q).toBe('piz')
  })

  it('keeps text typed while an earlier write is still arriving', async () => {
    const router = await open('/')
    act(() => box.hook.setQ('piz'))
    act(() => box.hook.flush())
    act(() => box.hook.setQ('pizza'))
    await wait(0)
    expect(box.hook.q).toBe('pizza')
    await wait(400)
    expect(router.history.location.href).toBe('/?q=pizza')
  })

  it('comes back after visiting a place', async () => {
    const router = await open('/')
    act(() => { box.hook.setQ('pizza'); box.hook.setCategory('food') })
    act(() => box.hook.flush())
    await wait(0)
    await act(async () => { await router.navigate({ to: '/place' as never }) })
    await act(async () => { router.history.back() })
    await wait(50)
    expect(router.history.location.href).toBe('/?q=pizza&category=food')
    expect([box.hook.q, box.hook.category]).toEqual(['pizza', 'food'])
  })

  it('clears when the logo link opens a plain /', async () => {
    const router = await open('/?q=pizza')
    await act(async () => { await router.navigate({ to: '/', search: {} as never }) })
    await wait(400)
    expect(box.hook.q).toBe('')
    expect(router.history.location.href).toBe('/')
  })
})
