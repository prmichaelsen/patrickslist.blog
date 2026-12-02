// Generic full-screen modal framework.
// Renders content into #modal-root via createPortal.
// Add <div id="modal-root" /> to __root.tsx body.
// Add id="page-root" to the main content wrapper for inert management.
//
// iOS keyboard fix (robust pattern):
//   The modal uses a --vvh CSS variable for height (not state-driven top/height).
//   On open, both html and body are scroll-locked so iOS cannot auto-scroll the
//   background page out from under the fixed modal.
//   visualViewport resize/scroll events update --vvh and reset scrollY to 0,
//   cancelling iOS's forced scroll when a textarea gains focus.
//   focusin events on the modal also trigger a delayed re-read (50ms + 300ms)
//   because iOS fires visualViewport events late relative to keyboard animation.
//
// Usage:
//   {isOpen && (
//     <Modal label="My modal" onClose={handleClose} zIndex={1000}>
//       <p>content</p>
//     </Modal>
//   )}
//
// Debug overlay: append ?vvdebug=1 to the URL to show a live readout of
// window.innerHeight, visualViewport.height/offsetTop, window.scrollY, and
// document.activeElement. Screenshot this on iPhone if the bug persists.

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// ── Module-level scroll lock & vvh ────────────────────────────────────────────
// Shared across all Modal instances so nested modals don't double-lock.

let _modalDepth = 0
let _savedScrollY = 0
let _vvRafId: number | null = null

function _lockScroll(): void {
  _savedScrollY = window.scrollY
  document.documentElement.style.overflow = 'hidden'
  document.body.style.position = 'fixed'
  document.body.style.top      = `-${_savedScrollY}px`
  document.body.style.width    = '100%'
  document.body.style.overflow = 'hidden'
}

function _unlockScroll(): void {
  document.documentElement.style.overflow = ''
  document.body.style.position = ''
  document.body.style.top      = ''
  document.body.style.width    = ''
  document.body.style.overflow = ''
  window.scrollTo(0, _savedScrollY)
}

function _updateVvh(): void {
  const vv = window.visualViewport
  if (!vv) return
  document.documentElement.style.setProperty('--vvh', `${vv.height}px`)
  // Reset any iOS-forced scroll so the fixed modal stays at y=0.
  window.scrollTo(0, 0)
}

function _scheduleVvh(): void {
  if (_vvRafId !== null) cancelAnimationFrame(_vvRafId)
  _vvRafId = requestAnimationFrame(() => {
    _vvRafId = null
    _updateVvh()
  })
}

// ── Debug overlay ─────────────────────────────────────────────────────────────

function VvDebugOverlay() {
  const [info, setInfo] = useState({
    innerH: 0, vvH: 0, vvOff: 0, scrollY: 0, activeEl: 'none',
  })

  useEffect(() => {
    function update() {
      const vv = window.visualViewport
      setInfo({
        innerH:   window.innerHeight,
        vvH:      vv ? Math.round(vv.height)    : 0,
        vvOff:    vv ? Math.round(vv.offsetTop) : 0,
        scrollY:  Math.round(window.scrollY),
        activeEl: document.activeElement
          ? (document.activeElement.tagName.toLowerCase() +
             (document.activeElement.id ? '#' + document.activeElement.id : ''))
          : 'none',
      })
    }
    update()
    const id = setInterval(update, 200)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={{
      position:       'fixed',
      top:            8,
      left:           8,
      zIndex:         99999,
      background:     'rgba(0,0,0,0.85)',
      color:          '#0f0',
      fontFamily:     'monospace',
      fontSize:       11,
      padding:        '6px 10px',
      borderRadius:   4,
      lineHeight:     1.7,
      pointerEvents:  'none',
    }}>
      <div>innerH: {info.innerH}</div>
      <div>vvH:    {info.vvH}</div>
      <div>vvOff:  {info.vvOff}</div>
      <div>scrollY:{info.scrollY}</div>
      <div>active: {info.activeEl}</div>
    </div>
  )
}

// ── Modal ─────────────────────────────────────────────────────────────────────

export interface ModalProps {
  /** Accessible label for the dialog. */
  label: string
  /** Called when Escape key is pressed. Caller must remove the modal. */
  onClose: () => void
  /** Stack depth — first modal 1000, second 1001, etc. */
  zIndex?: number
  children: React.ReactNode
}

export function Modal({ label, onClose, zIndex = 1000, children }: ModalProps) {
  const ref  = useRef<HTMLDivElement>(null)
  const [root, setRoot]           = useState<Element | null>(null)
  const [showDebug, setShowDebug] = useState(false)

  // Locate the portal target and check debug flag after mount (guard SSR).
  useEffect(() => {
    setRoot(document.getElementById('modal-root'))
    setShowDebug(new URLSearchParams(window.location.search).get('vvdebug') === '1')
  }, [])

  // Scroll lock + inert + vvh listener — managed by depth counter so nested
  // modals don't double-lock.
  useEffect(() => {
    _modalDepth++
    if (_modalDepth === 1) {
      _lockScroll()
      document.getElementById('page-root')?.setAttribute('inert', '')
      document.getElementById('pl-chat-panel')?.setAttribute('inert', '')
      _updateVvh()
      window.visualViewport?.addEventListener('resize', _scheduleVvh)
      window.visualViewport?.addEventListener('scroll', _scheduleVvh)
    }
    return () => {
      _modalDepth--
      if (_modalDepth === 0) {
        _unlockScroll()
        document.getElementById('page-root')?.removeAttribute('inert')
        document.getElementById('pl-chat-panel')?.removeAttribute('inert')
        window.visualViewport?.removeEventListener('resize', _scheduleVvh)
        window.visualViewport?.removeEventListener('scroll', _scheduleVvh)
        if (_vvRafId !== null) { cancelAnimationFrame(_vvRafId); _vvRafId = null }
        document.documentElement.style.removeProperty('--vvh')
      }
    }
  }, [])

  // focusin: re-run vvh with delays because iOS fires visualViewport events
  // late relative to the keyboard animation (50ms and 300ms cover both).
  useEffect(() => {
    const el = ref.current
    if (!el) return
    function onFocusIn() {
      _updateVvh()
      setTimeout(_updateVvh, 50)
      setTimeout(_updateVvh, 300)
    }
    el.addEventListener('focusin', onFocusIn)
    return () => el.removeEventListener('focusin', onFocusIn)
  }, [])

  // Focus management + Escape + focus trap.
  useEffect(() => {
    const el = ref.current
    if (!el) return

    const FOCUSABLE =
      'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),' +
      'textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

    // Move focus to first focusable element.
    el.querySelectorAll<HTMLElement>(FOCUSABLE)[0]?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== 'Tab') return
      const dialog = ref.current
      if (!dialog) return
      const els   = dialog.querySelectorAll<HTMLElement>(FOCUSABLE)
      if (els.length === 0) return
      const first = els[0]
      const last  = els[els.length - 1]
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  if (!root) return null

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      style={{
        position:     'fixed',
        top:          0,
        left:         0,
        right:        0,
        // --vvh is set to visualViewport.height when any modal is open;
        // falls back to 100dvh on browsers without visualViewport.
        height:       'var(--vvh, 100dvh)',
        zIndex,
        background:   'var(--bg)',
        display:      'flex',
        flexDirection:'column',
        // iOS safe areas
        paddingLeft:  'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        overflow:     'hidden',
      }}
    >
      {children}
      {showDebug && <VvDebugOverlay />}
    </div>,
    root,
  )
}
