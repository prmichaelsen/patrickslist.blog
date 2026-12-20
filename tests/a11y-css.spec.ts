/**
 * a11y-css.spec.ts
 *
 * Guards the three CSS accessibility fixes from the a11y-auditor's
 * 2026-12-20 audit: search focus ring (WCAG 2.4.7), text contrast of the
 * AI badge button and search placeholder (1.4.3), and reduced motion.
 *
 * The real src/index.css is injected into minimal markup, so the tests
 * read the shipped rules rather than a copy.
 */

import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const css = readFileSync(fileURLToPath(new URL('../src/index.css', import.meta.url)), 'utf8')
  .replace(/@import[^;]*;/g, '')

const HTML = `<!doctype html><html><head><style>${css}</style></head><body>
  <label class="zine-search"><input id="q" placeholder="Search" /></label>
  <div class="ai-badge-row-inner"><button class="ai-badge-btn" id="badge"><svg width="15" height="15"></svg><span>Enhanced results</span></button></div>
  <div id="inline" style="transition: max-height 150ms ease;"></div>
  <div id="spin" style="animation: spin 1s linear infinite;"></div>
</body></html>`

function luminance([r, g, b]: number[]) {
  const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function ratio(a: number[], b: number[]) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
function rgb(s: string) { return (s.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number) }

test('search box shows a focus ring when the input is focused', async ({ page }) => {
  await page.setContent(HTML)
  const box = page.locator('.zine-search')
  const before = await box.evaluate((e) => getComputedStyle(e).outlineStyle)
  expect(before).toBe('none')
  await page.keyboard.press('Tab')
  await expect(page.locator('#q')).toBeFocused()
  const o = await box.evaluate((e) => {
    const s = getComputedStyle(e)
    return { style: s.outlineStyle, width: s.outlineWidth, offset: s.outlineOffset }
  })
  expect(o).toEqual({ style: 'solid', width: '2px', offset: '3px' })
})

test('AI badge button text and search placeholder meet 4.5:1', async ({ page }) => {
  await page.setContent(HTML)
  const badge = await page.locator('#badge').evaluate((e) => getComputedStyle(e).color)
  const white = [255, 255, 255]
  expect(ratio(rgb(badge), white)).toBeGreaterThanOrEqual(4.5)
  const ph = await page.locator('#q').evaluate((e) => getComputedStyle(e, '::placeholder').color)
  expect(ratio(rgb(ph), white)).toBeGreaterThanOrEqual(4.5)
})

test('reduced motion removes transitions and animation loops', async ({ page }) => {
  await page.setContent(HTML)
  const read = () => page.evaluate(() => ({
    tr: getComputedStyle(document.getElementById('inline')!).transitionDuration,
    anim: getComputedStyle(document.getElementById('spin')!).animationIterationCount,
  }))
  const normal = await read()
  expect(normal.tr).toBe('0.15s')
  expect(normal.anim).toBe('infinite')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reduced = await read()
  expect(parseFloat(reduced.tr)).toBeLessThan(0.001)
  expect(reduced.anim).toBe('1')
})
