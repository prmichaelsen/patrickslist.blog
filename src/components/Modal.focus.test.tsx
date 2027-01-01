// @vitest-environment jsdom
// WCAG 2.4.3: the modal gives focus back to its opener and inerts the page.
import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Modal } from './Modal'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement
let page: HTMLElement
let modalRoot: HTMLElement
let root: Root

function Harness({ open }: { open: boolean }) {
  return open ? (
    <Modal label="Rec" onClose={() => {}}>
      <button id="inside">Close</button>
    </Modal>
  ) : null
}

beforeEach(() => {
  document.body.innerHTML =
    '<div id="page-root"><a id="opener" href="#r">Card</a><button id="chip">Chip</button></div><div id="modal-root"></div>'
  page = document.getElementById('page-root')!
  modalRoot = document.getElementById('modal-root')!
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})

describe('Modal focus return', () => {
  it.each(['opener', 'chip'])('returns focus to #%s on close', (id) => {
    const el = document.getElementById(id)!
    el.focus()
    expect(document.activeElement).toBe(el)

    act(() => root.render(<Harness open />))
    act(() => root.render(<Harness open />)) // second render: root portal target resolved
    expect(modalRoot.querySelector('[role="dialog"]')).not.toBeNull()
    expect(document.activeElement).not.toBe(el)

    act(() => root.render(<Harness open={false} />))
    expect(modalRoot.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(el)
  })

  it('does not throw when the opener was removed while the modal was open', () => {
    const el = document.getElementById('chip')!
    el.focus()
    act(() => root.render(<Harness open />))
    el.remove()
    expect(() => act(() => root.render(<Harness open={false} />))).not.toThrow()
  })
})

describe('Modal keyboard use while its content loads', () => {
  it('takes focus and closes on Escape with no second render', () => {
    const onClose = vi.fn()
    document.getElementById('chip')!.focus()
    act(() => root.render(<Modal label="Rec" onClose={onClose}><button id="inside">Close</button></Modal>))
    expect(document.activeElement).toBe(document.getElementById('inside'))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('leaves focus where it is when the parent re-renders with a new onClose', () => {
    const view = () => (
      <Modal label="Rec" onClose={() => {}}>
        <button>Close</button>
        <a id="link" href="#maps">Maps</a>
      </Modal>
    )
    act(() => root.render(view()))
    document.getElementById('link')!.focus()
    act(() => root.render(view()))
    expect(document.activeElement).toBe(document.getElementById('link'))
  })
})

describe('Modal inert background', () => {
  it('makes the page inert while open and clears it on close', () => {
    act(() => root.render(<Harness open />))
    expect(page.hasAttribute('inert')).toBe(true)
    expect(modalRoot.hasAttribute('inert')).toBe(false)
    act(() => root.render(<Harness open={false} />))
    expect(page.hasAttribute('inert')).toBe(false)
  })
})
