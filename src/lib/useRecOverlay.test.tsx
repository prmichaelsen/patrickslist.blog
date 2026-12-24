// @vitest-environment jsdom
// The rec-detail overlay shared by the desktop chat panel and /ask.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { useRecOverlay } from './useRecOverlay'
import * as storage from './chat-storage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Overlay = ReturnType<typeof useRecOverlay>
function Probe({ onState }: { onState: (s: Overlay) => void }) {
  onState(useRecOverlay())
  return null
}

let root: ReturnType<typeof createRoot> | undefined
function mount() {
  const box = {} as { state: Overlay }
  root = createRoot(document.createElement('div'))
  act(() => root!.render(<Probe onState={s => { box.state = s }} />))
  return box
}
afterEach(() => { act(() => root?.unmount()); vi.restoreAllMocks() })

const back = () => act(() => { window.dispatchEvent(new PopStateEvent('popstate')) })

describe('useRecOverlay', () => {
  it('opens with a history entry, loads the place and closes on popstate', async () => {
    vi.spyOn(storage, 'fetchRec').mockResolvedValue({ slug: 'cartel' } as never)
    const push = vi.spyOn(history, 'pushState')
    const box = mount()
    await act(() => box.state.handleOpenRec('cartel', 'Cartel'))
    expect(push).toHaveBeenCalledWith({ layer: 'rec', slug: 'cartel' }, '')
    expect(box.state.openRecData).toMatchObject({ slug: 'cartel', loading: false, error: false })
    back()
    expect(box.state.openRecData).toBeNull()
  })

  it('shows the error state when the fetch fails', async () => {
    vi.spyOn(storage, 'fetchRec').mockRejectedValue(new Error('404'))
    const box = mount()
    await act(() => box.state.handleOpenRec('gone', 'Gone'))
    expect(box.state.openRecData).toMatchObject({ rec: null, loading: false, error: true })
  })

  it('does not reopen when the fetch settles after the overlay was closed', async () => {
    let finish: (v: never) => void = () => {}
    vi.spyOn(storage, 'fetchRec').mockReturnValue(new Promise(r => { finish = r }))
    const box = mount()
    let opening: Promise<void> = Promise.resolve()
    act(() => { opening = box.state.handleOpenRec('cartel', 'Cartel') })
    back()
    await act(async () => { finish({ slug: 'cartel' } as never); await opening })
    expect(box.state.openRecData).toBeNull()
  })
})
