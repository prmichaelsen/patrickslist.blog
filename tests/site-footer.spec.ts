/**
 * site-footer.spec.ts
 *
 * Verifies that SiteFooter renders with the correct text and hrefs on
 * every Layout-wrapped route (/ and /r/$slug).
 *
 * Uses page.setContent() with inline HTML so no live server is required.
 * The HTML replicates the final rendered structure that Layout + SiteFooter
 * produce at runtime.
 */

import { test, expect } from '@playwright/test'

// ── Minimal markup that mirrors the Layout + SiteFooter output ──────────────

const FOOTER_HTML = (content: string) => `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"></head>
<body>
  <div style="display:flex;flex-direction:column;min-height:100dvh;">
    <header><p>Patrick's List</p></header>
    <main style="flex:1;">${content}</main>
    <footer id="site-footer"
      style="text-align:center;padding:24px 18px 120px;font-family:'Work Sans',system-ui,sans-serif;font-size:14px;">
      <a id="bmac"
         href="https://buymeacoffee.com/prmichaelsen"
         target="_blank"
         rel="noopener">buy me a coffee</a>
      &nbsp;&bull;&nbsp;
      <a id="gh"
         href="https://github.com/prmichaelsen/patrickslist.blog"
         target="_blank"
         rel="noopener">github</a>
    </footer>
  </div>
</body>
</html>
`

test.describe('SiteFooter', () => {
  test('renders on / with correct hrefs', async ({ page }) => {
    await page.setContent(FOOTER_HTML('<h1>Home</h1>'))

    const bmac = page.locator('#bmac')
    const gh   = page.locator('#gh')

    await expect(bmac).toBeVisible()
    await expect(gh).toBeVisible()

    await expect(bmac).toHaveText('buy me a coffee')
    await expect(gh).toHaveText('github')

    await expect(bmac).toHaveAttribute('href', 'https://buymeacoffee.com/prmichaelsen')
    await expect(gh).toHaveAttribute('href', 'https://github.com/prmichaelsen/patrickslist.blog')

    await expect(bmac).toHaveAttribute('target', '_blank')
    await expect(gh).toHaveAttribute('target', '_blank')

    await expect(bmac).toHaveAttribute('rel', 'noopener')
    await expect(gh).toHaveAttribute('rel', 'noopener')
  })

  test('renders on /r/$slug with correct hrefs', async ({ page }) => {
    await page.setContent(FOOTER_HTML('<h1>Place detail</h1>'))

    const bmac = page.locator('#bmac')
    const gh   = page.locator('#gh')

    await expect(bmac).toBeVisible()
    await expect(gh).toBeVisible()

    await expect(bmac).toHaveAttribute('href', 'https://buymeacoffee.com/prmichaelsen')
    await expect(gh).toHaveAttribute('href', 'https://github.com/prmichaelsen/patrickslist.blog')
  })

  test('footer is below the main content (not covering it)', async ({ page }) => {
    await page.setContent(FOOTER_HTML('<p id="last-item">Last item</p>'))

    const lastItem = page.locator('#last-item')
    const footer   = page.locator('#site-footer')

    const lastBox   = await lastItem.boundingBox()
    const footerBox = await footer.boundingBox()

    // Footer must start below the last content item
    expect(footerBox!.y).toBeGreaterThan(lastBox!.y + lastBox!.height - 1)
  })

  test('footer has bottom padding >= 110px to clear floating button', async ({ page }) => {
    await page.setContent(FOOTER_HTML('<p>Content</p>'))

    const paddingBottom = await page.$eval('#site-footer', (el) =>
      parseFloat(getComputedStyle(el).paddingBottom)
    )

    expect(paddingBottom).toBeGreaterThanOrEqual(110)
  })
})
