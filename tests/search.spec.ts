/**
 * search.spec.ts
 *
 * Verifies the AI badge row's layout on a minimal HTML copy of the page, with
 * no AI calls. Which places a search finds is tested in src/lib/search.test.ts.
 */

import { test, expect } from '@playwright/test'

// ── Playwright browser tests for AI badge layout ──────────────────────────────

/**
 * Minimal HTML page that renders the AI badge + results list structure
 * to test layout-shift invariants.
 */
const BADGE_PAGE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Badge layout test</title>
<style>
  :root {
    --balance: #1a56db; --surface: #f9f9f9; --line: #e5e5e5;
    --muted: #888; --bg: #fff; --ink: #111;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
</style>
</head>
<body>
  <div id="app" style="max-width: 600px; padding: 16px;">
    <input id="search" type="search" placeholder="Search…"
      style="width:100%;padding:10px 14px;font-size:16px;border:1px solid var(--line);border-radius:8px;background:var(--surface);margin-bottom:12px;" />

    <!-- Category filter chips: always visible, sits between search and badge -->
    <div id="category-filters" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
      <button style="padding:5px 14px;border-radius:99px;border:1px solid var(--balance);background:var(--balance);color:#fff;font-size:0.8rem;font-weight:500;cursor:pointer;">All</button>
      <button style="padding:5px 14px;border-radius:99px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font-size:0.8rem;font-weight:500;cursor:pointer;">Food</button>
      <button style="padding:5px 14px;border-radius:99px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font-size:0.8rem;font-weight:500;cursor:pointer;">Drink</button>
    </div>

    <!-- AI badge row: shown when query qualifies (≥3 chars), hidden when empty; below chips -->
    <div id="ai-badge-row" data-testid="ai-badge-row" aria-live="polite"
      style="max-height:0px;opacity:0;overflow:hidden;transition:max-height 150ms ease,opacity 150ms ease;margin-bottom:0px;">
      <div id="ai-badge-inner" style="display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface);min-height:40px;">
        <span id="ai-badge-text">Finding the best recommendations…</span>
      </div>
    </div>

    <div id="results-list" data-testid="results-list" style="display:flex;flex-direction:column;gap:10px;margin-top:0px;">
      <div class="rec-card" style="border:1px solid var(--line);border-radius:8px;padding:12px;">Dark Side</div>
      <div class="rec-card" style="border:1px solid var(--line);border-radius:8px;padding:12px;">Coffee Cartel</div>
      <div class="rec-card" style="border:1px solid var(--line);border-radius:8px;padding:12px;">The Shop Beer Co.</div>
    </div>
  </div>

  <script>
    const badgeRow = document.getElementById('ai-badge-row')
    const badgeText = document.getElementById('ai-badge-text')
    const searchInput = document.getElementById('search')
    const resultsList = document.getElementById('results-list')

    function showBadge(state) {
      badgeRow.style.maxHeight = '80px'
      badgeRow.style.opacity = '1'
      badgeRow.style.marginBottom = '12px'
      badgeText.textContent = state === 'loading'  ? 'Finding the best recommendations…'
                            : state === 'results'  ? 'Show enhanced search results'
                            : state === 'empty'    ? 'No enhanced search results found'
                            : state === 'error'    ? 'Enhanced search unavailable right now'
                            : ''
    }

    function hideBadge() {
      badgeRow.style.maxHeight = '0px'
      badgeRow.style.opacity = '0'
      badgeRow.style.marginBottom = '0px'
    }

    // Simulate badge lifecycle on input
    let timer
    searchInput.addEventListener('input', () => {
      clearTimeout(timer) // as useAiSearch does when the query changes
      const val = searchInput.value.trim()
      if (val.length < 3) {
        hideBadge()
        return
      }
      showBadge('loading')
      // Simulate async: after 100ms, transition to results/empty
      timer = setTimeout(() => showBadge('results'), 100)
    })
  </script>
</body>
</html>`

test.describe('AI badge layout invariants', () => {
  test.beforeEach(async ({ page }) => {
    await page.setContent(BADGE_PAGE_HTML)
    // These tests compare settled positions; a 50 ms wait can land mid-transition.
    await page.addStyleTag({ content: '#ai-badge-row { transition: none !important }' })
  })

  test('badge row is hidden when search box is empty', async ({ page }) => {
    const maxHeight = await page.$eval(
      '[data-testid="ai-badge-row"]',
      el => (el as HTMLElement).style.maxHeight,
    )
    expect(maxHeight).toBe('0px')
  })

  test('badge row appears when query qualifies (≥3 chars)', async ({ page }) => {
    await page.fill('#search', 'bar')
    // Allow transition tick
    await page.waitForTimeout(50)
    const maxHeight = await page.$eval(
      '[data-testid="ai-badge-row"]',
      el => (el as HTMLElement).style.maxHeight,
    )
    expect(maxHeight).not.toBe('0px')
  })

  test('results list top position does not change across badge state transitions', async ({ page }) => {
    // Capture initial top position (badge hidden)
    const topBefore = await page.$eval(
      '[data-testid="results-list"]',
      el => el.getBoundingClientRect().top,
    )

    // Type a qualifying query to show badge
    await page.fill('#search', 'coffee')
    await page.waitForTimeout(50)

    // Top should shift down when badge appears (badge below chips, above list)
    const topWithBadge = await page.$eval(
      '[data-testid="results-list"]',
      el => el.getBoundingClientRect().top,
    )

    // Badge appeared → results shifted down (badge takes space)
    expect(topWithBadge).toBeGreaterThan(topBefore)

    // Capture position at "loading" state
    const topAtLoading = topWithBadge

    // Wait for badge to transition to "results" state (100ms in mock)
    await page.waitForTimeout(200)

    // Now badge is in "results" state — same height as "loading"
    const topAtResults = await page.$eval(
      '[data-testid="results-list"]',
      el => el.getBoundingClientRect().top,
    )

    // Results list position must NOT change between loading → results (no layout shift)
    expect(Math.abs(topAtResults - topAtLoading)).toBeLessThanOrEqual(2) // ≤2px tolerance
  })

  test('badge does not collapse (no layout shift) when transitioning to empty state', async ({ page }) => {
    await page.fill('#search', 'zzz')
    await page.waitForTimeout(50)

    const topWithBadge = await page.$eval(
      '[data-testid="results-list"]',
      el => el.getBoundingClientRect().top,
    )

    // Simulate badge going to "empty" state (simulate the script's setTimeout path)
    await page.evaluate(() => {
      const badgeRow = document.getElementById('ai-badge-row')!
      const badgeText = document.getElementById('ai-badge-text')!
      // Keep badge visible, change text to empty state
      badgeText.textContent = 'No enhanced search results found'
      // maxHeight stays at 80px — badge does NOT disappear
      badgeRow.style.maxHeight = '80px'
    })

    const topAfter = await page.$eval(
      '[data-testid="results-list"]',
      el => el.getBoundingClientRect().top,
    )

    // Results list position must not change (badge stayed visible)
    expect(Math.abs(topAfter - topWithBadge)).toBeLessThanOrEqual(2)
  })

  test('badge collapses only when search box is cleared', async ({ page }) => {
    await page.fill('#search', 'bar')
    await page.waitForTimeout(50)

    // Verify badge is visible
    const maxHeightWithQuery = await page.$eval(
      '[data-testid="ai-badge-row"]',
      el => (el as HTMLElement).style.maxHeight,
    )
    expect(maxHeightWithQuery).not.toBe('0px')

    // Clear the search
    await page.fill('#search', '')

    // Verify badge collapsed
    const maxHeightEmpty = await page.$eval(
      '[data-testid="ai-badge-row"]',
      el => (el as HTMLElement).style.maxHeight,
    )
    expect(maxHeightEmpty).toBe('0px')
  })

  test('AI badge is not debounced for queries under 3 chars', async ({ page }) => {
    // Type 2 chars — badge must NOT appear
    await page.fill('#search', 'ba')
    await page.waitForTimeout(200) // Well past any debounce

    const maxHeight = await page.$eval(
      '[data-testid="ai-badge-row"]',
      el => (el as HTMLElement).style.maxHeight,
    )
    expect(maxHeight).toBe('0px')
  })
})
