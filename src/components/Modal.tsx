// Generic full-screen modal framework.
// Renders content into #modal-root via createPortal.
// Add <div id="modal-root" /> to __root.tsx body.
//
// Usage:
//   {isOpen && (
//     <Modal label="My modal" onClose={handleClose} zIndex={1000}>
//       <p>content</p>
//     </Modal>
//   )}

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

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
  const ref = useRef<HTMLDivElement>(null)
  const [root, setRoot] = useState<Element | null>(null)

  // Locate the portal target after mount (guard against SSR).
  useEffect(() => {
    setRoot(document.getElementById('modal-root'))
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
        inset: 0,
        height: '100dvh',
        width: '100%',
        zIndex,
        background: 'var(--bg)',
        display: 'flex',
        flexDirection: 'column',
        // iOS safe areas
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingLeft: 'env(safe-area-inset-left, 0px)',
        paddingRight: 'env(safe-area-inset-right, 0px)',
      }}
    >
      {children}
    </div>,
    root,
  )
}
