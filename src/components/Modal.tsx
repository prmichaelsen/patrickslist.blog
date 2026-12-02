// Generic full-screen modal framework.
// Renders content into #modal-root via createPortal.
// Add <div id="modal-root" /> to __root.tsx body.
// Add id="page-root" to the main content wrapper for inert management.
//
// iOS keyboard fix: sizes the modal to window.visualViewport so the
// layout (header + scrollable messages + composer) fits within the
// visible area and never lets the header scroll off or background
// show through.
//
// Usage:
//   {isOpen && (
//     <Modal label="My modal" onClose={handleClose} zIndex={1000}>
//       <p>content</p>
//     </Modal>
//   )}

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { computeModalPosition } from '~/utils/modal-lock'

export interface ModalProps {
  /** Accessible label for the dialog. */
  label: string
  /** Called when Escape key is pressed. Caller must remove the modal. */
  onClose: () => void
  /** Stack depth — first modal 1000, second 1001, etc. */
  zIndex?: number
  children: React.ReactNode
}

// Module-level depth counter so nested modals don't double-toggle inert.
let _modalDepth = 0

export function Modal({ label, onClose, zIndex = 1000, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [root, setRoot] = useState<Element | null>(null)

  // Track visualViewport so the modal stays properly sized when iOS
  // keyboard opens (offsetTop/height change as the viewport shifts).
  const [vpTop, setVpTop] = useState(0)
  const [vpHeight, setVpHeight] = useState<number | null>(null)

  // Locate the portal target after mount (guard against SSR).
  useEffect(() => {
    setRoot(document.getElementById('modal-root'))
  }, [])

  // Manage inert on the page-root so nothing behind the modal can
  // scroll or take focus — this stops iOS from showing form-nav arrows
  // for inputs that are outside the modal.
  // Also inert the desktop chat panel (#pl-chat-panel) if it exists so
  // it cannot receive focus while a rec-detail modal is open on top.
  useEffect(() => {
    _modalDepth++
    if (_modalDepth === 1) {
      document.getElementById('page-root')?.setAttribute('inert', '')
      document.getElementById('pl-chat-panel')?.setAttribute('inert', '')
    }
    return () => {
      _modalDepth--
      if (_modalDepth === 0) {
        document.getElementById('page-root')?.removeAttribute('inert')
        document.getElementById('pl-chat-panel')?.removeAttribute('inert')
      }
    }
  }, [])

  // Sync to visualViewport on every resize/scroll event.
  // Falls back to 100dvh when visualViewport is not available (old browsers).
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    function update() {
      const pos = computeModalPosition({ offsetTop: vv!.offsetTop, height: vv!.height })
      setVpTop(pos.top)
      setVpHeight(pos.height)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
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
      const els = dialog.querySelectorAll<HTMLElement>(FOCUSABLE)
      if (els.length === 0) return
      const first = els[0]
      const last = els[els.length - 1]
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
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
        position: 'fixed',
        // Align to the visual viewport so the modal tracks the visible
        // area when the iOS keyboard shrinks the viewport.
        top: `${vpTop}px`,
        left: 0,
        right: 0,
        height: vpHeight != null ? `${vpHeight}px` : '100dvh',
        zIndex,
        background: 'var(--bg)',
        display: 'flex',
        flexDirection: 'column',
        // iOS safe areas — top handled by visualViewport offset
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
        // Children must handle their own overflow (messages scroll, header/composer fixed)
        overflow: 'hidden',
      }}
    >
      {children}
    </div>,
    root,
  )
}
