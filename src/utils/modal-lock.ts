/**
 * Scroll-lock utilities for iOS-safe modal behavior.
 *
 * iOS Safari ignores `overflow: hidden` on body when modals open.
 * The position:fixed trick freezes the background completely:
 *   - record scrollY before locking
 *   - set body position:fixed with top = -scrollY
 *   - restore on unlock, then scroll back to saved position
 *
 * Also exports a helper to compute modal position from visualViewport
 * for the keyboard-resize tracking in Modal.tsx.
 */

export interface ViewportSnapshot {
  offsetTop: number
  height: number
}

/**
 * Compute the CSS top/height values to apply to a fixed modal
 * so it tracks the visible viewport even when the iOS keyboard is open.
 */
export function computeModalPosition(vv: ViewportSnapshot) {
  return { top: vv.offsetTop, height: vv.height }
}

/**
 * Lock body scroll the iOS-safe way.
 * Returns the scrollY value that must be passed to unlockBodyScroll.
 */
export function lockBodyScroll(): number {
  const scrollY = window.scrollY
  document.body.style.position = 'fixed'
  document.body.style.top      = `-${scrollY}px`
  document.body.style.width    = '100%'
  document.body.style.overflow = 'hidden'
  return scrollY
}

/**
 * Restore body scroll after a lockBodyScroll call.
 * Pass the scrollY returned by lockBodyScroll.
 */
export function unlockBodyScroll(scrollY: number): void {
  document.body.style.position = ''
  document.body.style.top      = ''
  document.body.style.width    = ''
  document.body.style.overflow = ''
  window.scrollTo(0, scrollY)
}
