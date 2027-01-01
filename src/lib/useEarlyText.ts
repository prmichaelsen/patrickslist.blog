/* @scry.entry
id: code.patrickslist-use-early-text~2ab0bb9f
kind: code
status: active
weight: 0.3
tags: ["topic:patrickslist", "patrickslist", "topic:hydration", "hydration"]
summary: >
  Hook that keeps text a visitor typed into a server-rendered box before the scripts loaded. Also:
  useEarlyText, hydration wipes input, text erased on load, search box, composer.
applies: adding a controlled text box to a server-rendered page, debugging typed text that disappears
seeded_questions:
  - "Why does text typed into patrickslist disappear on page load?"
  - "hydration erases typed text"
@scry.entry.end */
/**
 * Keeps text typed into a server-rendered box before the scripts loaded. React
 * would otherwise put its own (empty) value back on the first re-render. A
 * layout effect, so it reads the box before any passive effect can cause one.
 */

import { useLayoutEffect, type RefObject } from 'react'

export function useEarlyText(
  ref:      RefObject<HTMLInputElement | HTMLTextAreaElement | null>,
  value:    string,
  onChange: (text: string) => void,
) {
  useLayoutEffect(() => {
    const typed = ref.current?.value
    if (typed !== undefined && typed !== value) onChange(typed)
    // Mount only: after that, React owns the box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
