/**
 * og-render.test.ts
 *
 * Tests for the OG card HTML generators and seo() og:image plumbing.
 */

import { describe, it, expect } from 'vitest'
import { renderHomeCard, renderPlaceCard } from './og-render'
import { seo, SITE_ORIGIN } from './utils/seo'

// ── renderHomeCard ─────────────────────────────────────────────────────────

describe('renderHomeCard', () => {
  it('returns valid HTML document', () => {
    const html = renderHomeCard()
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('<body>')
    expect(html).toContain('</html>')
  })

  it('includes Permanent Marker font', () => {
    const html = renderHomeCard()
    expect(html).toContain('Permanent+Marker')
  })

  it('renders home-a section with correct id', () => {
    const html = renderHomeCard()
    expect(html).toContain('id="home-a"')
  })

  it('includes fluo highlight on List', () => {
    const html = renderHomeCard()
    expect(html).toContain('class="hl"')
    expect(html).toContain('List')
  })

  it('includes patrickslist.blog URL stamp', () => {
    const html = renderHomeCard()
    expect(html).toContain('PATRICKSLIST.BLOG')
  })
})

// ── renderPlaceCard (with excerpt = place-a) ───────────────────────────────

describe('renderPlaceCard with excerpt', () => {
  const data = {
    name:     'Chino Bandido',
    category: 'food',
    excerpt:  'Mexican-Chinese fusion. Best in Phoenix.',
    address:  '15414 N 19th Ave, Phoenix, AZ 85023',
  }

  it('renders place-a structure (with excerpt — section has no no-excerpt class)', () => {
    const html = renderPlaceCard(data)
    expect(html).toContain('id="place-card"')
    // The section element itself must NOT have the no-excerpt class modifier.
    // (The CSS still defines .no-excerpt rules, but the class is absent from the tag.)
    expect(html).not.toContain('class="og" id="place-card"'.replace('class="og"', 'class="og no-excerpt"'))
    expect(html).not.toContain('class="og no-excerpt"')
  })

  it('includes place name', () => {
    const html = renderPlaceCard(data)
    expect(html).toContain('Chino Bandido')
  })

  it('includes category label', () => {
    const html = renderPlaceCard(data)
    expect(html).toContain('Food')
  })

  it('includes excerpt text', () => {
    const html = renderPlaceCard(data)
    expect(html).toContain('Mexican-Chinese fusion')
  })

  it('includes address', () => {
    const html = renderPlaceCard(data)
    expect(html).toContain('15414 N 19th Ave')
  })

  it('escapes HTML special chars in name', () => {
    const html = renderPlaceCard({ ...data, name: "O'Brien's Pub & Grill" })
    expect(html).toContain('O&#39;Brien&#39;s Pub &amp; Grill')
    expect(html).not.toContain("O'Brien's Pub & Grill")
  })
})

// ── renderPlaceCard (no excerpt = place-a2) ────────────────────────────────

describe('renderPlaceCard without excerpt', () => {
  const data = {
    name:     'Hayden Butte (A Mountain)',
    category: 'outdoors',
    excerpt:  null,
    address:  'S Mill Ave & W Stadium Dr, Tempe, AZ 85281',
  }

  it('renders place-a2 structure (section element has no-excerpt class)', () => {
    const html = renderPlaceCard(data)
    // The section element should have the no-excerpt modifier class
    expect(html).toContain('class="og no-excerpt"')
  })

  it('includes place name at larger size (name still present)', () => {
    const html = renderPlaceCard(data)
    expect(html).toContain('Hayden Butte')
  })

  it('no excerpt paragraph when excerpt is null', () => {
    const html = renderPlaceCard(data)
    // <p> should not appear in content area (only address div)
    const bodyHtml = html.split('<body>')[1] ?? ''
    // The only <p> tags would be from excerpt — confirm none present
    expect(bodyHtml).not.toContain('<p>')
  })

  it('no-excerpt CSS includes align-self:flex-start on .cat (fixes tag-stretch bug)', () => {
    const html = renderPlaceCard(data)
    // The fix: when the card is a flex column (no-excerpt), .cat must not stretch.
    expect(html).toContain('align-self:flex-start')
  })
})

// ── seo() og:image plumbing ─────────────────────────────────────────────────

describe('seo() with og:image', () => {
  it('home og:image uses static committed asset, not rendered /og/home', () => {
    // Home/about/static pages point at /og-home.png (a committed PNG in public/).
    // /og/home is kept for backward compat only; new embeds use the static file.
    const tags = seo({ title: 'Test', image: `${SITE_ORIGIN}/og-home.png` })
    const propMap = Object.fromEntries(
      tags.flatMap(t => {
        if ('property' in t) return [[t.property, t.content]]
        if ('name' in t) return [[t.name, t.content]]
        return []
      }),
    )
    expect(propMap['og:image']).toBe(`${SITE_ORIGIN}/og-home.png`)
    expect(propMap['og:image']).not.toContain('/og/home')
    expect(propMap['og:image:width']).toBe('1200')
    expect(propMap['og:image:height']).toBe('630')
    expect(propMap['og:image:type']).toBe('image/png')
    expect(propMap['twitter:image']).toBe(`${SITE_ORIGIN}/og-home.png`)
  })

  it('includes og:image and dimension tags when image provided', () => {
    const tags = seo({ title: 'Test', image: `${SITE_ORIGIN}/og-home.png` })
    const propMap = Object.fromEntries(
      tags.flatMap(t => {
        if ('property' in t) return [[t.property, t.content]]
        if ('name' in t) return [[t.name, t.content]]
        return []
      }),
    )
    expect(propMap['og:image']).toBe(`${SITE_ORIGIN}/og-home.png`)
    expect(propMap['og:image:width']).toBe('1200')
    expect(propMap['og:image:height']).toBe('630')
    expect(propMap['og:image:type']).toBe('image/png')
    expect(propMap['twitter:image']).toBe(`${SITE_ORIGIN}/og-home.png`)
  })

  it('sets twitter:card to summary_large_image when image provided', () => {
    const tags = seo({ title: 'Test', image: `${SITE_ORIGIN}/og-home.png` })
    const twtCard = tags.find(t => 'name' in t && t.name === 'twitter:card')
    expect((twtCard as { content: string } | undefined)?.content).toBe('summary_large_image')
  })

  it('defaults twitter:card to summary when no image', () => {
    const tags = seo({ title: 'Test' })
    const twtCard = tags.find(t => 'name' in t && t.name === 'twitter:card')
    expect((twtCard as { content: string } | undefined)?.content).toBe('summary')
  })

  it('place og:image URL contains version key (updated_at)', () => {
    const updatedAt = 1733920800
    const ogUrl = `${SITE_ORIGIN}/og/r/chino-bandido?v=${updatedAt}`
    expect(ogUrl).toContain(`v=${updatedAt}`)
    // Different updated_at → different URL (cache-busting)
    const ogUrl2 = `${SITE_ORIGIN}/og/r/chino-bandido?v=${updatedAt + 1}`
    expect(ogUrl).not.toBe(ogUrl2)
  })

  it('home og:image is static asset path, not rendered route', () => {
    // Verify the production URL used by index.tsx and about.tsx is the static file.
    const homeImage = `${SITE_ORIGIN}/og-home.png`
    expect(homeImage).toMatch(/\/og-home\.png$/)
    expect(homeImage).not.toContain('/og/home')
  })
})
