/** The drag handle on the left edge of the docked chat panel. */

import React, { useState } from 'react'
import { PANEL_MIN_W, PANEL_MAX_W, type usePanelResize } from '~/lib/usePanelResize'

export function PanelResizeHandle({ panelW, isDragging, handleProps }: ReturnType<typeof usePanelResize>) {
  const [hover, setHover] = useState(false)

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize chat panel"
      aria-valuenow={panelW}
      aria-valuemin={PANEL_MIN_W}
      aria-valuemax={PANEL_MAX_W}
      tabIndex={0}
      style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '8px', cursor: 'col-resize', zIndex: 1, touchAction: 'none', outline: 'none' }}
      {...handleProps}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '1px', background: isDragging || hover ? 'var(--balance)' : 'var(--line)', transition: 'background 0.15s' }} />
      {(hover || isDragging) && (
        <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', gap: '3px', pointerEvents: 'none' }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ width: '4px', height: '4px', borderRadius: '50%', background: isDragging ? 'var(--balance)' : 'var(--muted)' }} />
          ))}
        </div>
      )}
      <style>{`[role="separator"]:focus-visible { outline: 2px solid var(--balance); outline-offset: -2px; }`}</style>
    </div>
  )
}
