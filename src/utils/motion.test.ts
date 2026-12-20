import { describe, it, expect, afterEach, vi } from 'vitest'
import { scrollBehavior } from './motion'

function mockMatchMedia(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduce && q.includes('prefers-reduced-motion: reduce'),
  }))
}

describe('scrollBehavior', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is smooth when the visitor has no motion preference', () => {
    mockMatchMedia(false)
    expect(scrollBehavior()).toBe('smooth')
  })

  it('is auto (instant) when the visitor asks for reduced motion', () => {
    mockMatchMedia(true)
    expect(scrollBehavior()).toBe('auto')
  })
})
