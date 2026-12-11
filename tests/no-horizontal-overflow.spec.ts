/**
 * no-horizontal-overflow.spec.ts
 *
 * Regression guard for the patrickslist.blog 12px horizontal overflow bug
 * (2026-12-11). Root cause: `.halftone-circle { position: absolute;
 * right: -30px }` inside the home-page hero section extended 12px past the
 * right viewport edge, making `scrollWidth` 402 at a 390px iPhone viewport.
 *
 * Fix: `overflow-x: clip` on the hero section (and on body as a safety net).
 * `clip` does NOT create a scroll container (so `position:sticky` on the
 * header is unaffected), and it closes the CSS body/html overflow-propagation
 * loophole that lets `scrollWidth` exceed `clientWidth` even with
 * `overflow-x: hidden` on body.
 *
 * Tests use `page.setContent()` with inline HTML that replicates the
 * relevant structure and CSS from index.css for each route family.
 * No live server required.
 */

import { test, expect } from '@playwright/test'

// ── Shared: body + halftone-circle CSS from index.css ──────────────────────

const BASE_STYLES = `
  *, *::before, *::after { box-sizing: border-box; }
  body {
    margin: 0;
    overflow-x: clip;
  }
  .halftone-circle {
    position: absolute;
    right: -30px;
    top: -10px;
    width: 200px;
    height: 200px;
    border-radius: 50%;
    pointer-events: none;
  }
  @media (min-width: 680px) {
    .halftone-circle { width: 320px; height: 320px; right: 0; }
  }
  /* Layout component: max-width wrapper with side padding */
  .main-wrapper {
    max-width: 1180px;
    margin: 0 auto;
    width: 100%;
    padding: 0 18px 120px;
  }
`

// ── Page HTML generators ───────────────────────────────────────────────────

function homePageHtml(heroOverflow = 'clip') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${BASE_STYLES}
/* Hero section clip — THE FIX */
.hero { position: relative; padding: 24px 0 36px; overflow-x: ${heroOverflow}; }
</style>
</head>
<body>
<div id="page-root">
  <div class="main-wrapper">
    <section class="hero">
      <div class="halftone-circle" aria-hidden="true"></div>
      <h1 style="font-size:clamp(64px,19vw,190px);line-height:0.86;margin:0;">Patrick's List</h1>
    </section>
    <div style="height:600px;"></div>
  </div>
</div>
</body>
</html>`
}

function placeDetailHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${BASE_STYLES}
.detail-name { font-size: clamp(32px, 8vw, 56px); line-height: 1; margin: 0 0 12px; }
.detail-body-block { background: #fff; border: 2px solid #111; padding: 22px 20px; }
</style>
</head>
<body>
<div class="main-wrapper">
  <h1 class="detail-name">Cartel Coffee Lab</h1>
  <div class="detail-body-block"><p>Great coffee.</p></div>
</div>
</body>
</html>`
}

function askPageHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${BASE_STYLES}
#ask-root { height: 100dvh; display: flex; flex-direction: column; }
#ask-messages { flex: 1; min-height: 0; overflow-y: auto; padding: 16px; }
#ask-composer { flex-shrink: 0; border-top: 2px solid #111; padding: 10px 12px; }
</style>
</head>
<body>
<div id="ask-root">
  <header style="border-bottom:2px solid #111;height:52px;flex-shrink:0;"></header>
  <div id="ask-messages"><p>Ask anything about the neighborhood.</p></div>
  <div id="ask-composer">
    <textarea rows="1" style="width:100%;font-size:16px;"></textarea>
  </div>
</div>
</body>
</html>`
}

function aboutPageHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
${BASE_STYLES}
.about-body-block { background: #fff; border: 2px solid #111; padding: 24px 22px; line-height: 1.7; }
</style>
</head>
<body>
<div class="main-wrapper">
  <div class="about-body-block">
    <p>About this list.</p>
  </div>
</div>
</body>
</html>`
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function measureOverflow(page: import('@playwright/test').Page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
}

// ── Tests ──────────────────────────────────────────────────────────────────

const VIEWPORTS = [320, 375, 390, 430]

test.describe('no horizontal overflow — home page', () => {
  for (const w of VIEWPORTS) {
    test(`scrollWidth <= clientWidth at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 812 })
      await page.setContent(homePageHtml('clip'))
      const { scrollWidth, clientWidth } = await measureOverflow(page)
      expect(
        scrollWidth,
        `home page overflow at ${w}px: scrollWidth=${scrollWidth} clientWidth=${clientWidth}`,
      ).toBeLessThanOrEqual(clientWidth)
    })
  }

  // Guard: without the fix (overflow:visible on hero section), the circle WOULD overflow.
  // This test documents the regression scenario.
  test('overflow IS present without hero clip (regression guard documents the bug)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 812 })
    await page.setContent(homePageHtml('visible'))
    const { scrollWidth, clientWidth } = await measureOverflow(page)
    // Without the clip, the halftone-circle extends past the viewport.
    // We just document that scrollWidth > clientWidth here.
    expect(scrollWidth).toBeGreaterThan(clientWidth)
  })
})

test.describe('no horizontal overflow — place detail page', () => {
  for (const w of VIEWPORTS) {
    test(`scrollWidth <= clientWidth at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 812 })
      await page.setContent(placeDetailHtml())
      const { scrollWidth, clientWidth } = await measureOverflow(page)
      expect(
        scrollWidth,
        `detail page overflow at ${w}px: scrollWidth=${scrollWidth} clientWidth=${clientWidth}`,
      ).toBeLessThanOrEqual(clientWidth)
    })
  }
})

test.describe('no horizontal overflow — /ask page', () => {
  for (const w of VIEWPORTS) {
    test(`scrollWidth <= clientWidth at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 812 })
      await page.setContent(askPageHtml())
      const { scrollWidth, clientWidth } = await measureOverflow(page)
      expect(
        scrollWidth,
        `/ask overflow at ${w}px: scrollWidth=${scrollWidth} clientWidth=${clientWidth}`,
      ).toBeLessThanOrEqual(clientWidth)
    })
  }
})

test.describe('no horizontal overflow — about page', () => {
  for (const w of VIEWPORTS) {
    test(`scrollWidth <= clientWidth at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 812 })
      await page.setContent(aboutPageHtml())
      const { scrollWidth, clientWidth } = await measureOverflow(page)
      expect(
        scrollWidth,
        `about overflow at ${w}px: scrollWidth=${scrollWidth} clientWidth=${clientWidth}`,
      ).toBeLessThanOrEqual(clientWidth)
    })
  }
})
