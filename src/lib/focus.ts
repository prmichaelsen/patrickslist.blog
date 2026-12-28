/**
 * Buttons that remove themselves (New chat, example badges) would leave focus on
 * <body>. They hand it to the chat box of the same chat view first.
 */
export function focusComposer(from: Element) {
  from.closest('[data-chat-root]')
    ?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Chat message"]')
    ?.focus()
}

/** True when a click came from the keyboard. Phones then keep the keyboard closed on a tap. */
export function fromKeyboard(e: { detail: number }): boolean {
  return e.detail === 0
}
