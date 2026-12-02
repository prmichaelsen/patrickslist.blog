/**
 * Scroll-lock utilities for iOS-safe modal behavior.
 *
 * iOS Safari ignores `overflow: hidden` on body alone when modals open.
 * The robust pattern locks BOTH html and body:
 *   - html: overflow hidden (prevents rubber-band scroll)
 *   - body: position fixed, top -scrollY, width 100%, overflow hidden
 * Restore scrollY on unlock.
 *
 * Also exports computeModalPosition, kept for backward compatibility and
 * tests. Modal.tsx now uses the --vvh CSS-variable approach instead of
 * top/height state derived from this function.
 */

export interface ViewportSnapshot {
  offsetTop: number
  height: number
}

/**
 * @deprecated Modal.tsx now sets the --vvh CSS variable directly.
 * Kept for backward compatibility and existing tests.
 *
 * Compute the CSS top/height values to apply to a fixed modal
 * so it tracks the visible viewport even when the iOS keyboard is open.
 */
export function computeModalPosition(vv: ViewportSnapshot) {
  return { top: vv.offsetTop, height: vv.height }
}

/**
 * Lock body scroll the iOS-safe way (html + body).
 * Returns the scrollY value that must be passed to unlockBodyScroll.
 */
export function lockBodyScroll(): number {
  const scrollY = window.scrollY
  document.documentElement.style.overflow = 'hidden'
  document.body.style.position = 'fixed'
  document.body.style.top      = `-${scrollY}px`
  document.body.style.width    = '100%'
  document.body.style.overflow = 'hidden'
  return scrollY
}

/**
 * Restore scroll after a lockBodyScroll call.
 * Pass the scrollY returned by lockBodyScroll.
 */
export function unlockBodyScroll(scrollY: number): void {
  document.documentElement.style.overflow = ''
  document.body.style.position = ''
  document.body.style.top      = ''
  document.body.style.width    = ''
  document.body.style.overflow = ''
  window.scrollTo(0, scrollY)
}
