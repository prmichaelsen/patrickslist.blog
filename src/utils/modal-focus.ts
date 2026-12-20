// Focus return and background inerting for Modal (WCAG 2.4.3).
//
// A modal records the element that had focus when it opened and gives focus
// back to it when it closes, so keyboard and screen-reader users land where
// they were. While any modal is open, the page content behind it is inert.

let inertDepth = 0
const inerted: Element[] = []

/** The element to return focus to, or null when focus was on nothing useful. */
export function captureOpener(doc: Document = document): HTMLElement | null {
  const el = doc.activeElement
  if (!(el instanceof HTMLElement) || el === doc.body) return null
  return el
}

/** Focus the opener again if it is still on the page. */
export function restoreOpener(opener: HTMLElement | null): void {
  if (opener && opener.isConnected) opener.focus()
}

/**
 * Mark every direct child of <body> except the modal root (and scripts) as
 * inert. Counted, so stacked modals share one inert state. Returns a release
 * function; the last release removes the attribute.
 */
export function inertBackground(modalRoot: Element | null, doc: Document = document): () => void {
  if (inertDepth === 0) {
    for (const child of Array.from(doc.body.children)) {
      if (child === modalRoot || child.tagName === 'SCRIPT') continue
      if (child.hasAttribute('inert')) continue
      child.setAttribute('inert', '')
      inerted.push(child)
    }
  }
  inertDepth += 1
  let released = false
  return () => {
    if (released) return
    released = true
    inertDepth -= 1
    if (inertDepth === 0) {
      for (const child of inerted.splice(0)) child.removeAttribute('inert')
    }
  }
}
