/**
 * Screen-reader announcements for Ask Pat (a11y audit 2026-12-20, finding 2,
 * WCAG 4.1.3): replies and the Thinking state land in a polite log region,
 * and an error is its own alert outside that region (so it is read once).
 */
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { MessageList } from './MessageList'
import type { Message } from '~/lib/chat-storage'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

function render(props: { messages?: Message[]; loading?: boolean; error?: string | null }) {
  act(() => {
    root.render(
      <MessageList
        messages={props.messages ?? []}
        loading={props.loading ?? false}
        error={props.error ?? null}
        onBadgeTap={() => {}}
        onRecClick={() => {}}
      />,
    )
  })
}

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('MessageList screen-reader announcements', () => {
  it('has a polite log region that announces additions only', () => {
    render({})
    const log = host.querySelector('[role="log"]')
    expect(log).not.toBeNull()
    expect(log!.getAttribute('aria-live')).toBe('polite')
    expect(log!.getAttribute('aria-relevant')).toBe('additions')
    expect(log!.getAttribute('aria-label')).toBeTruthy()
  })

  it('puts replies and the Thinking state inside the log region', () => {
    const messages: Message[] = [
      { role: 'user', text: 'best tacos?' },
      { role: 'assistant', text: 'Try Tacos Chiwas.' },
    ] as Message[]
    render({ messages, loading: true })
    const log = host.querySelector('[role="log"]')!
    expect(log.textContent).toContain('Try Tacos Chiwas.')
    expect(log.querySelector('.chat-bubble-thinking')).not.toBeNull()
  })

  it('announces an error as an alert outside the log region', () => {
    render({ error: 'Pat is unavailable right now.' })
    const alert = host.querySelector('[role="alert"]')
    expect(alert).not.toBeNull()
    expect(alert!.textContent).toBe('Pat is unavailable right now.')
    expect(host.querySelector('[role="log"]')!.contains(alert)).toBe(false)
  })

  it('renders no alert when there is no error', () => {
    render({})
    expect(host.querySelector('[role="alert"]')).toBeNull()
  })
})
