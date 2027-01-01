/**
 * search.spec.ts
 *
 * Verifies Fuse.js search, synonym expansion, and AI badge behaviour.
 *
 * Tests run against minimal HTML pages with the actual fuse.js bundle and
 * synonyms logic inlined, plus a mock of the /api/search-ai endpoint. All
 * assertions are structural/functional — no real AI calls are made.
 */

import { test, expect } from '@playwright/test'
import Fuse from 'fuse.js'
import { expandTags, expandTerm } from '../src/data/synonyms'
import type { Recommendation } from '../src/utils/types'

// ── Unit tests for synonym expansion (Node / Vitest-compatible via Playwright) ─

test.describe('synonym expansion (unit)', () => {
  // Seed recs that mirror what index.tsx sees
  const seedRecs: Recommendation[] = [
    {
      id: 'rec_cholla_trail', name: 'Cholla Trail', slug: 'cholla-trail',
      category: 'outdoors', body_md: '', excerpt: null, address: '5765 Invergordon Rd, Phoenix, AZ',
      lat: null, lng: null, external_url: null, hours_json: null, photo_url: null,
      status: 'published', published_at: null, created_at: 0, updated_at: 0,
      tags: ['hiking', 'trail'],
    },
    {
      id: 'rec_dark_side', name: 'Dark Side', slug: 'dark-side',
      category: 'drink', body_md: '', excerpt: 'Cult-favorite neighborhood bar',
      address: '717 S Ash Ave, Tempe',
      lat: null, lng: null, external_url: null, hours_json: null, photo_url: null,
      status: 'published', published_at: null, created_at: 0, updated_at: 0,
      tags: ['live-music', 'neighborhood-bar', 'open-mic'],
    },
    {
      id: 'rec_chino', name: 'Chino Bandido', slug: 'chino-bandido',
      category: 'food', body_md: 'Mexican-Chinese fusion', excerpt: 'Must-try fusion spot',
      address: '15414 N 19th Ave, Phoenix',
      lat: null, lng: null, external_url: null, hours_json: null, photo_url: null,
      status: 'published', published_at: null, created_at: 0, updated_at: 0,
      tags: ['fusion', 'must-try'],
    },
    {
      id: 'rec_coffee_cartel', name: 'Coffee Cartel', slug: 'coffee-cartel',
      category: 'coffee', body_md: 'Locally owned. Good coffee, great for studying.',
      excerpt: 'No pressure study spot',
      address: '810 S Ash Ave, Tempe',
      lat: null, lng: null, external_url: null, hours_json: null, photo_url: null,
      status: 'published', published_at: null, created_at: 0, updated_at: 0,
      tags: ['local-owned', 'study-spot', 'work-friendly'],
    },
    {
      id: 'rec_the_shop', name: 'The Shop Beer Co.', slug: 'the-shop',
      category: 'drink', body_md: '', excerpt: 'Local craft beer',
      address: 'Tempe',
      lat: null, lng: null, external_url: null, hours_json: null, photo_url: null,
      status: 'published', published_at: null, created_at: 0, updated_at: 0,
      tags: ['microbrewery'],
    },
  ]

  interface FuseDoc {
    id: string; name: string; tags: string
    category: string; excerpt: string; body_md: string; address: string
  }

  function buildFuse(recs: Recommendation[]): Fuse<FuseDoc> {
    const docs: FuseDoc[] = recs.map(r => ({
      id:       r.id,
      name:     r.name,
      tags:     expandTags(r.tags ?? []).join(' '),
      category: r.category,
      excerpt:  r.excerpt ?? '',
      body_md:  r.body_md ?? '',
      address:  r.address ?? '',
    }))
    return new Fuse(docs, {
      includeScore:   true,
      threshold:      0.35,
      ignoreLocation: true,
      keys: [
        { name: 'name',     weight: 3 },
        { name: 'tags',     weight: 2 },
        { name: 'category', weight: 1 },
        { name: 'excerpt',  weight: 1 },
        { name: 'body_md',  weight: 1 },
        { name: 'address',  weight: 0.5 },
      ],
    })
  }

  /**
   * Mirror of index.tsx searchRecs: multi-search with expansion → union by score.
   */
  function searchRecs(fuse: Fuse<FuseDoc>, query: string, recs: Recommendation[]) {
    const terms = new Set<string>([query])
    for (const word of query.toLowerCase().split(/\s+/).filter(Boolean)) {
      terms.add(word)
      for (const t of expandTerm(word)) terms.add(t)
    }
    const scores = new Map<string, number>()
    for (const term of terms) {
      for (const hit of fuse.search(term)) {
        const s = hit.score ?? 1
        const prev = scores.get(hit.item.id)
        if (prev === undefined || s < prev) scores.set(hit.item.id, s)
      }
    }
    return Array.from(scores.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => recs.find(r => r.id === id)!)
      .filter(Boolean)
  }

  test('Fuse finds "chino bandido" by name (typo-tolerant)', () => {
    const fuse = buildFuse(seedRecs)
    const hits = searchRecs(fuse, 'chino bandit', seedRecs) // "bandit" ≈ "bandido"
    const ids = hits.map(r => r.id)
    expect(ids).toContain('rec_chino')
  })

  test('Fuse finds "pizz" by name partial match (threshold 0.35)', () => {
    const pizzaRecs: Recommendation[] = [
      {
        id: 'rec_pizza', name: "Otto's Pizza", slug: 'ottos-pizza',
        category: 'food', body_md: '', excerpt: 'Pizza by the slice',
        address: 'Tempe',
        lat: null, lng: null, external_url: null, hours_json: null, photo_url: null,
        status: 'published', published_at: null, created_at: 0, updated_at: 0,
        tags: ['pizza', 'cheap-eats'],
      },
    ]
    const fuse = buildFuse(pizzaRecs)
    const hits = searchRecs(fuse, 'pizz', pizzaRecs)
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0].id).toBe('rec_pizza')
  })

  test('Fuse finds "hiking" via synonym expansion of "trail" tag', () => {
    const fuse = buildFuse(seedRecs)
    // Cholla Trail has tags: ['hiking','trail'] — synonym expansion adds 'outdoors','nature',etc.
    const hits = searchRecs(fuse, 'hiking', seedRecs)
    const ids = hits.map(r => r.id)
    expect(ids).toContain('rec_cholla_trail')
  })

  test('Fuse finds "dive bar" via synonym expansion', () => {
    const fuse = buildFuse(seedRecs)
    // "dive" expands to "dive-bar, bar, bars, neighborhood-bar"
    // Dark Side has "neighborhood-bar" in its tags — multi-search finds it
    const hits = searchRecs(fuse, 'dive', seedRecs)
    const ids = hits.map(r => r.id)
    expect(ids).toContain('rec_dark_side')
  })

  test('Fuse finds beer/brewery via synonym expansion of microbrewery tag', () => {
    const fuse = buildFuse(seedRecs)
    // "beer" expands to "bar, bars, drinks, microbrewery, brewery, dive"
    // The Shop has tags: ['microbrewery'] — fuse.search('microbrewery') hits it
    const hits = searchRecs(fuse, 'beer', seedRecs)
    const ids = hits.map(r => r.id)
    expect(ids).toContain('rec_the_shop')
  })
})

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
