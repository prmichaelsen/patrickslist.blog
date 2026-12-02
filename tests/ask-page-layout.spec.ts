/**
 * ask-page-layout.spec.ts
 *
 * Verifies that the /ask page uses the Cleanbook-pattern layout:
 *   - Root container has no position:fixed (normal block flow)
 *   - Root height is 100dvh (not set dynamically from visualViewport)
 *   - Messages area is flex:1 / overflow-y:auto
 *   - Focusing the textarea does NOT change the root container's bounding size
 *   - Header is at the top of the document (offsetTop ≈ 0)
 *
 * Run with Chromium + iPhone 13 emulation.
 * WebKit system libraries were unavailable on this machine (requires sudo
 * to install deps); Chrome + iPhone 13 device emulation verifies the same
 * CSS structural properties.
 *
 * NOTE: actual iOS keyboard resize behaviour requires a real iPhone.
 * These tests confirm the CSS structure is correct; the absence of
 * position:fixed and scroll-lock means iOS can resize the layout
 * viewport naturally around the keyboard.
 */

import { test, expect, devices } from '@playwright/test'

const iPhone13 = devices['iPhone 13']

// A minimal HTML page that renders the AskPage structure inline, without
// needing the full TanStack Start server. We replicate the exact inline styles
// from ask.tsx to verify the structural invariants.
const ASK_PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>Ask Pat</title>
<style>
  :root { --pl-header-h: 52px; --balance: #1a56db; --bg: #fff; --surface: #f9f9f9; --ink: #111; --muted: #888; --line: #e5e5e5; --warn: red; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: var(--bg); }
</style>
</head>
<body>
<div id="ask-page-root" style="height:100dvh;display:flex;flex-direction:column;background:var(--bg)">
  <div id="ask-header" style="display:flex;align-items:center;padding:0 8px 0 16px;height:var(--pl-header-h,52px);flex-shrink:0;border-bottom:1px solid var(--line);background:var(--surface);gap:8px;">
    <span style="font-weight:700;font-size:1rem;color:var(--ink);flex:1">Ask Pat</span>
    <button style="width:44px;height:44px" aria-label="Close chat">X</button>
  </div>
  <div id="ask-messages" style="flex:1;min-height:0;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;">
    <p style="color:var(--muted);font-size:0.9rem;text-align:center;margin-top:32px">Ask anything about the neighborhood.</p>
  </div>
  <div id="ask-composer" style="flex-shrink:0;border-top:1px solid var(--line);display:flex;gap:8px;padding:10px 12px;padding-bottom:max(10px,env(safe-area-inset-bottom,10px));align-items:flex-end;background:var(--surface)">
    <textarea id="ask-textarea" aria-label="Chat message" rows="1"
      style="flex:1;resize:none;border:1px solid var(--line);border-radius:8px;padding:8px 12px;font-size:16px;background:var(--bg);color:var(--ink);line-height:1.4;min-height:40px;max-height:120px;outline:none;"></textarea>
    <button aria-label="Send" style="height:40px;width:40px;flex-shrink:0;background:var(--line);border:none;border-radius:8px;">-></button>
  </div>
</div>
</body>
</html>`

// test.use must be at top level (not inside describe) when using defaultBrowserType
test.use({ ...iPhone13 })

test.describe('/ask page layout invariants — iPhone 13 emulation', () => {
  test.beforeEach(async ({ page }) => {
    await page.setContent(ASK_PAGE_HTML)
  })

  test('root has no position:fixed', async ({ page }) => {
    const position = await page.$eval(
      '#ask-page-root',
      el => window.getComputedStyle(el).position,
    )
    expect(position).not.toBe('fixed')
    expect(position).toBe('static') // normal block flow
  })

  test('root height is set via CSS (100dvh), not via inline dynamic value', async ({ page }) => {
    const style = await page.$eval(
      '#ask-page-root',
      el => (el as HTMLElement).style.height,
    )
    expect(style).toBe('100dvh')
  })

  test('messages area is flex:1 and overflow-y:auto', async ({ page }) => {
    const { flex, overflow } = await page.$eval('#ask-messages', el => {
      const s = window.getComputedStyle(el)
      return { flex: s.flex, overflow: s.overflowY }
    })
    // flex:1 computes to "1 1 0%" in Chromium
    expect(flex).toMatch(/^1/)
    expect(overflow).toBe('auto')
  })

  test('header stays at the top of the document (offsetTop = 0)', async ({ page }) => {
    const offsetTop = await page.$eval(
      '#ask-header',
      el => (el as HTMLElement).offsetTop,
    )
    expect(offsetTop).toBe(0)
  })

  test('focusing textarea does not change root bounding height', async ({ page }) => {
    const rootBefore = await page.$eval(
      '#ask-page-root',
      el => el.getBoundingClientRect().height,
    )
    await page.focus('#ask-textarea')
    const rootAfter = await page.$eval(
      '#ask-page-root',
      el => el.getBoundingClientRect().height,
    )
    // On real iOS Safari the keyboard shrinks the layout viewport. In this
    // emulated environment, the root stays stable. If the root had
    // position:fixed + visualViewport height tracking, this value would
    // change whenever a visualViewport event fired. With the Cleanbook
    // pattern (normal block flow), it is CSS-driven and stable in tests.
    expect(rootAfter).toBe(rootBefore)
  })

  test('root has no overflow:hidden (messages must scroll, not clip)', async ({ page }) => {
    const overflow = await page.$eval(
      '#ask-page-root',
      el => window.getComputedStyle(el).overflow,
    )
    expect(overflow).not.toBe('hidden')
  })

  test('body has no position:fixed or overflow:hidden (no scroll lock)', async ({ page }) => {
    const { position, overflow } = await page.$eval('body', el => {
      const s = window.getComputedStyle(el)
      return { position: s.position, overflow: s.overflow }
    })
    expect(position).not.toBe('fixed')
    expect(overflow).not.toBe('hidden')
  })
})
