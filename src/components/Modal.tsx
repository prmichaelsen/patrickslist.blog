// Generic full-screen modal overlay.
// Renders content into #modal-root via createPortal.
// Requires <div id="modal-root" /> in __root.tsx body.
//
// Usage: used for the rec-detail overlay and the desktop chat overlay.
// The rec-detail panel has NO text input, so the iOS keyboard is never
// involved. This modal does NOT need visualViewport tracking or body
// scroll lock. height: 100dvh is correct and stable.
//
// Phone chat moved to the /ask route (normal page, Cleanbook pattern).
// That is the fix for the iOS keyboard bug.

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { captureOpener, restoreOpener, inertBackground } from '~/utils/modal-focus'

const FOCUSABLE =
  'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),' +
  'textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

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

  // Locate the portal target after mount (guard SSR).
  useEffect(() => {
    setRoot(document.getElementById('modal-root')) // eslint-disable-line react-hooks/set-state-in-effect
  }, [])

  // Return focus to the opener on close, and make the page behind inert while
  // open. Runs once on mount (not per onClose change), so the opener is
  // captured before focus moves into the dialog. Release inert before
  // refocusing, because an inert element cannot take focus.
  useEffect(() => {
    const opener = captureOpener()
    const release = inertBackground(document.getElementById('modal-root'))
    return () => {
      release()
      restoreOpener(opener)
    }
  }, [])

  // Move focus into the dialog once, when it is first drawn (`root` is set).
  // Not tied to onClose: callers pass a new one each render, and that would
  // pull focus back to the first control.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
  }, [root])

  // Escape + focus trap.
  useEffect(() => {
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
        position:      'fixed',
        top:           0,
        left:          0,
        right:         0,
        height:        '100dvh',
        zIndex,
        background:    'var(--bg)',
        display:       'flex',
        flexDirection: 'column',
        paddingLeft:   'env(safe-area-inset-left, 0px)',
        paddingRight:  'env(safe-area-inset-right, 0px)',
        overflow:      'hidden',
      }}
    >
      {children}
    </div>,
    root,
  )
}
