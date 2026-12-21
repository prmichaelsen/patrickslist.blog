/**
 * Client side of Cloudflare Turnstile for Ask Pat. The widget is invisible:
 * it runs only when the server answers `needs_turnstile` (a visitor with no
 * server-issued session), and yields one single-use token per call.
 * The site key is public by design; the secret lives in the Worker.
 */

export const TURNSTILE_SITE_KEY = '0x4AAAAAAG7OtWuafowJjTh7'

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const TIMEOUT_MS = 30_000

interface TurnstileApi {
  render:  (el: HTMLElement, opts: Record<string, unknown>) => string
  execute: (id: string) => void
  remove:  (id: string) => void
}

declare global {
  interface Window { turnstile?: TurnstileApi }
}

let scriptPromise: Promise<TurnstileApi> | null = null

function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT_SRC
    s.async = true
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')))
    s.onerror = () => { scriptPromise = null; reject(new Error('turnstile script failed')) }
    document.head.appendChild(s)
  })
  return scriptPromise
}

/** Resolve with a fresh Turnstile token, or reject if the check cannot run. */
export async function getTurnstileToken(siteKey: string = TURNSTILE_SITE_KEY): Promise<string> {
  const api = await loadScript()
  return new Promise<string>((resolve, reject) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    let widgetId = ''
    const done = (fn: () => void) => {
      clearTimeout(timer)
      if (widgetId) api.remove(widgetId)
      host.remove()
      fn()
    }
    const timer = setTimeout(() => done(() => reject(new Error('turnstile timeout'))), TIMEOUT_MS)
    widgetId = api.render(host, {
      sitekey: siteKey,
      execution: 'execute',
      appearance: 'interaction-only',
      callback: (token: string) => done(() => resolve(token)),
      'error-callback': () => done(() => reject(new Error('turnstile error'))),
      'timeout-callback': () => done(() => reject(new Error('turnstile expired'))),
    })
    api.execute(widgetId)
  })
}
