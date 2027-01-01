/** Text typed into a server-rendered box survives hydration. */
import { act, useEffect, useRef, useState } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import { useEarlyText } from './useEarlyText'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Box({ initial }: { initial: string }) {
  const [text, setText] = useState(initial)
  const [, rerender]    = useState(0)
  const ref = useRef<HTMLInputElement>(null)
  useEarlyText(ref, text, setText)
  // The re-render that used to erase the text.
  useEffect(() => rerender(1), []) // eslint-disable-line react-hooks/set-state-in-effect
  return <><input ref={ref} value={text} onChange={e => setText(e.target.value)} /><output>{text}</output></>
}

it.each([['', 'pizza'], ['pizza', 'pizza by the slice'], ['pizza', '']])('from %j, keeps %j', async (initial, typed) => {
  const host = document.createElement('div')
  host.innerHTML = renderToString(<Box initial={initial} />)
  const input = host.querySelector('input')!
  input.value = typed
  const root = await act(async () => hydrateRoot(host, <Box initial={initial} />))
  expect(input.value).toBe(typed)
  expect(host.querySelector('output')!.textContent).toBe(typed)
  act(() => root.unmount())
})
