/**
 * Width of the docked desktop chat panel: drag, keyboard and double-click
 * resizing, saved to localStorage. While dragging, --pl-panel-w is written
 * directly and the layout transition is off so the page tracks the handle.
 */

import React, { useState, useEffect, useRef } from 'react'

export const PANEL_MIN_W     = 320
export const PANEL_MAX_W     = 640
const PANEL_DEFAULT_W        = 380
const LS_PANEL_W_KEY         = 'askpat:panel-w'
const KEY_STEP               = 16

function readPanelW(): number {
  try {
    const v = localStorage.getItem(LS_PANEL_W_KEY)
    if (v === null) return PANEL_DEFAULT_W
    const n = parseInt(v, 10)
    return isNaN(n) ? PANEL_DEFAULT_W
      : Math.max(PANEL_MIN_W, Math.min(PANEL_MAX_W, n))
  } catch { return PANEL_DEFAULT_W }
}
function savePanelW(w: number) {
  try { localStorage.setItem(LS_PANEL_W_KEY, String(w)) } catch { /* ignore */ }
}
/** The panel never takes more than half the window. */
function panelMaxW(): number {
  return Math.min(PANEL_MAX_W, Math.floor(window.innerWidth * 0.5))
}
function setLayoutWidth(w: number) {
  document.body.style.setProperty('--pl-panel-w', `${w}px`)
}
function setTextSelection(value: '' | 'none') {
  ;(document.documentElement.style as CSSStyleDeclaration & Record<string, string>).webkitUserSelect = value
  document.documentElement.style.userSelect = value
}

export function usePanelResize() {
  const [panelW,     setPanelW]     = useState(PANEL_DEFAULT_W)
  const [isDragging, setIsDragging] = useState(false)
  const dragRef = useRef<{ startX: number; startW: number; lastW: number } | null>(null)

  // Hydrate after mount (localStorage and window width are unavailable on the server)
  useEffect(() => {
    setPanelW(readPanelW()) // eslint-disable-line react-hooks/set-state-in-effect
    function clamp() {
      const max = panelMaxW()
      setPanelW(prev => Math.max(PANEL_MIN_W, Math.min(max, prev)))
    }
    window.addEventListener('resize', clamp)
    return () => window.removeEventListener('resize', clamp)
  }, [])

  // Disable panel transition during drag so content tracks the handle instantly
  useEffect(() => {
    if (isDragging) {
      document.documentElement.style.setProperty('--pl-panel-transition-dur', '0s')
    } else {
      document.documentElement.style.removeProperty('--pl-panel-transition-dur')
    }
  }, [isDragging])

  function commit(w: number) {
    setPanelW(w)
    savePanelW(w)
    setLayoutWidth(w)
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { startX: e.clientX, startW: panelW, lastW: panelW }
    setIsDragging(true)
    setTextSelection('none')
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return
    const delta = dragRef.current.startX - e.clientX
    const newW  = Math.max(PANEL_MIN_W, Math.min(panelMaxW(), dragRef.current.startW + delta))
    dragRef.current.lastW = newW
    setPanelW(newW)
    setLayoutWidth(newW)
  }

  function onPointerUp() {
    if (!dragRef.current) return
    savePanelW(dragRef.current.lastW)
    dragRef.current = null
    setIsDragging(false)
    setTextSelection('')
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const next: Record<string, () => number> = {
      // The handle is the panel's left edge, so each arrow moves it that way.
      ArrowLeft:  () => Math.min(panelMaxW(), panelW + KEY_STEP),
      ArrowRight: () => Math.max(PANEL_MIN_W, panelW - KEY_STEP),
      Home:       () => panelMaxW(),
      End:        () => PANEL_MIN_W,
    }
    if (!next[e.key]) return
    e.preventDefault()
    commit(next[e.key]())
  }

  return {
    panelW,
    isDragging,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onDoubleClick:   () => commit(PANEL_DEFAULT_W),
      onKeyDown,
    },
  }
}
