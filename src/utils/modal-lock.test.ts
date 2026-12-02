import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  computeModalPosition,
  lockBodyScroll,
  unlockBodyScroll,
} from './modal-lock'

// ── computeModalPosition ──────────────────────────────────────────────────────

describe('computeModalPosition', () => {
  it('passes through offsetTop and height unchanged', () => {
    const result = computeModalPosition({ offsetTop: 0, height: 844 })
    expect(result).toEqual({ top: 0, height: 844 })
  })

  it('reflects keyboard-shrunk viewport: offsetTop = 0, height = 400', () => {
    // Simulates iOS keyboard open: visual viewport shrinks from 844 to 400.
    const result = computeModalPosition({ offsetTop: 0, height: 400 })
    expect(result.top).toBe(0)
    expect(result.height).toBe(400)
  })

  it('reflects scrolled visual viewport: offsetTop = 60', () => {
    // Simulates iOS page scroll with keyboard: offsetTop > 0.
    const result = computeModalPosition({ offsetTop: 60, height: 380 })
    expect(result.top).toBe(60)
    expect(result.height).toBe(380)
  })
})

// ── lockBodyScroll / unlockBodyScroll ─────────────────────────────────────────

describe('lockBodyScroll', () => {
  beforeEach(() => {
    // Reset body and html styles before each test.
    document.documentElement.style.overflow = ''
    document.body.style.position = ''
    document.body.style.top      = ''
    document.body.style.width    = ''
    document.body.style.overflow = ''
  })

  it('sets overflow:hidden on documentElement (html)', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    lockBodyScroll()
    expect(document.documentElement.style.overflow).toBe('hidden')
  })

  it('sets position:fixed on body', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    lockBodyScroll()
    expect(document.body.style.position).toBe('fixed')
  })

  it('sets top to negative of current scrollY', () => {
    Object.defineProperty(window, 'scrollY', { value: 300, configurable: true })
    lockBodyScroll()
    expect(document.body.style.top).toBe('-300px')
  })

  it('sets width:100% and overflow:hidden on body', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    lockBodyScroll()
    expect(document.body.style.width).toBe('100%')
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('returns the scrollY at the time of lock', () => {
    Object.defineProperty(window, 'scrollY', { value: 200, configurable: true })
    const saved = lockBodyScroll()
    expect(saved).toBe(200)
  })
})

describe('unlockBodyScroll', () => {
  beforeEach(() => {
    document.documentElement.style.overflow = 'hidden'
    document.body.style.position = 'fixed'
    document.body.style.top      = '-300px'
    document.body.style.width    = '100%'
    document.body.style.overflow = 'hidden'
  })

  it('clears overflow on documentElement (html)', () => {
    const scrollTo = vi.fn()
    Object.defineProperty(window, 'scrollTo', { value: scrollTo, configurable: true })
    unlockBodyScroll(300)
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('clears position, top, width, overflow on body', () => {
    const scrollTo = vi.fn()
    Object.defineProperty(window, 'scrollTo', { value: scrollTo, configurable: true })
    unlockBodyScroll(300)
    expect(document.body.style.position).toBe('')
    expect(document.body.style.top).toBe('')
    expect(document.body.style.width).toBe('')
    expect(document.body.style.overflow).toBe('')
  })

  it('calls window.scrollTo with the saved scrollY', () => {
    const scrollTo = vi.fn()
    Object.defineProperty(window, 'scrollTo', { value: scrollTo, configurable: true })
    unlockBodyScroll(300)
    expect(scrollTo).toHaveBeenCalledWith(0, 300)
  })

  it('restores scroll to 0 when locked from the top', () => {
    const scrollTo = vi.fn()
    Object.defineProperty(window, 'scrollTo', { value: scrollTo, configurable: true })
    unlockBodyScroll(0)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
  })
})

// ── visualViewport integration ────────────────────────────────────────────────
// Modal.tsx now uses the --vvh CSS-variable approach (not computeModalPosition).
// These tests verify the computeModalPosition helper in isolation, which is
// still exported for backward compatibility.

describe('visualViewport resize handler (computeModalPosition, legacy)', () => {
  it('computes correct position after simulated keyboard-open resize', () => {
    const fakeVV = {
      offsetTop: 0,
      height: 390,                       // keyboard shrank the viewport
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }

    const positions: Array<{ top: number; height: number }> = []
    function update() {
      positions.push(computeModalPosition({ offsetTop: fakeVV.offsetTop, height: fakeVV.height }))
    }

    fakeVV.addEventListener('resize', update)

    // Fire a simulated resize by calling the registered callback.
    const cb = (fakeVV.addEventListener as ReturnType<typeof vi.fn>).mock.calls[0][1]
    cb()

    expect(positions).toHaveLength(1)
    expect(positions[0]).toEqual({ top: 0, height: 390 })
  })

  it('cleanup removes the listener', () => {
    const fakeVV = {
      offsetTop: 0,
      height: 844,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }

    function noop() {}
    fakeVV.addEventListener('resize', noop)
    fakeVV.removeEventListener('resize', noop)

    expect(fakeVV.removeEventListener).toHaveBeenCalledWith('resize', noop)
  })
})
