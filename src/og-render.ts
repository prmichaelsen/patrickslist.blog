/**
 * og-render.ts
 *
 * Generates standalone 1200×630 HTML strings for OG image cards.
 * These are screenshotted by Browser Rendering; designed for 1200×630 at 1x.
 * Implements the approved designs: home-a and place-a / place-a2.
 *
 * No React, no TanStack Start — pure HTML strings served directly by worker.ts
 * at /og-render/* before TanStack Start gets a chance.
 */

export interface PlaceCardData {
  name:     string
  category: string
  excerpt:  string | null
  address:  string | null
}

const FONTS = `https://fonts.googleapis.com/css2?family=Permanent+Marker&family=Special+Elite&family=Archivo+Black&display=swap`

const CATEGORY_LABELS: Record<string, string> = {
  food:          'Food',
  drink:         'Drink',
  coffee:        'Coffee',
  shopping:      'Shopping',
  services:      'Services',
  entertainment: 'Entertainment',
  outdoors:      'Outdoors',
  other:         'Other',
}

const SHARED_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
:root{--paper:#f2f1ec;--ink:#0d0d0d;--fluo:#ff2f9a;
  --noise:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .16 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
body{width:1200px;height:630px;overflow:hidden;background:#888;margin:0}
.og{width:1200px;height:630px;position:relative;overflow:hidden;
  background:var(--paper) var(--noise);color:var(--ink);
  font-family:'Special Elite',monospace}
.marker{font-family:'Permanent Marker',cursive;font-weight:400}
.blk{font-family:'Archivo Black',sans-serif;text-transform:uppercase}
.halftone{position:absolute;border-radius:50%;
  background-image:radial-gradient(var(--fluo) 32%,transparent 34%);
  background-size:14px 14px;
  -webkit-mask-image:radial-gradient(circle,#000 30%,transparent 70%);
  mask-image:radial-gradient(circle,#000 30%,transparent 70%)}
.tape{position:absolute;width:170px;height:42px;background:rgba(222,214,180,.85);
  clip-path:polygon(3% 0,97% 6%,100% 50%,96% 100%,2% 94%,0 45%)}
.hl{display:inline-block;background:var(--fluo);color:var(--ink);
  padding:0 .12em;box-shadow:8px 8px 0 var(--ink)}
.url{position:absolute;font-family:'Archivo Black',sans-serif;font-size:26px;
  letter-spacing:.04em;background:var(--ink);color:var(--paper);padding:8px 16px}
`

const HOME_A_CSS = `
#home-a h1{position:absolute;left:70px;top:60px;margin:0;
  font-size:190px;line-height:.86;transform:rotate(-3deg)}
#home-a h1 .hl{margin-left:.3em;transform:rotate(2deg)}
#home-a .halftone{width:520px;height:520px;right:-60px;top:-80px}
#home-a .strip{position:absolute;left:90px;bottom:70px;
  background:var(--ink);color:var(--paper);font-size:30px;
  padding:16px 22px;max-width:30ch;transform:rotate(1deg)}
#home-a .url{right:60px;bottom:70px;transform:rotate(-2deg)}
`

const PLACE_A_CSS = `
.card{position:absolute;background:#fff;border:3px solid var(--ink)}
#place-card .card{left:70px;top:70px;width:1060px;height:470px;
  transform:rotate(-1.4deg);padding:60px 64px}
#place-card .tape{top:-22px;left:445px;transform:rotate(-4deg)}
#place-card .cat{font-size:24px;background:var(--fluo);padding:4px 12px;
  display:inline-block;transform:rotate(-2deg)}
#place-card h2{font-size:104px;line-height:.95;margin:20px 0 22px}
#place-card p{font-size:34px;margin:0 0 24px;max-width:40ch;line-height:1.3}
#place-card .addr{font-size:26px;border-top:3px dashed var(--ink);padding-top:16px}
#place-card .url{right:50px;bottom:34px;transform:rotate(-2deg);font-size:22px}
/* place-a2: no excerpt, name larger */
#place-card.no-excerpt .card{display:flex;flex-direction:column}
#place-card.no-excerpt .cat{align-self:flex-start}
#place-card.no-excerpt h2{font-size:124px;line-height:.95;margin:22px 0 auto;
  padding-bottom:28px}
`

function htmlDoc(css: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${FONTS}" rel="stylesheet">
<style>${css}</style>
</head>
<body>${body}</body>
</html>`
}

/** Render the home-a OG card HTML. */
export function renderHomeCard(): string {
  const css = SHARED_CSS + HOME_A_CSS
  const body = `
<section class="og" id="home-a">
  <div class="halftone"></div>
  <h1 class="marker">Patrick's<br><span class="hl">List</span></h1>
  <div class="strip">Patrick's list of favorite places
near Priest &amp; University in Tempe, AZ.</div>
  <div class="url">PATRICKSLIST.BLOG</div>
</section>`
  return htmlDoc(css, body)
}

/** Render the place-a / place-a2 OG card HTML. */
export function renderPlaceCard(data: PlaceCardData): string {
  const css = SHARED_CSS + PLACE_A_CSS
  const catLabel = CATEGORY_LABELS[data.category] ?? data.category
  const hasExcerpt = !!(data.excerpt && data.excerpt.trim())
  const noExcerptClass = hasExcerpt ? '' : ' no-excerpt'

  const PIN_SVG = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>`

  const excerptHtml = hasExcerpt
    ? `<p>${escHtml(data.excerpt!)}</p>`
    : ''

  const addrHtml = data.address
    ? `<div class="addr" style="display:flex;gap:10px;align-items:center">${PIN_SVG}${escHtml(data.address)}</div>`
    : ''

  const body = `
<section class="og${noExcerptClass}" id="place-card">
  <div class="card">
    <div class="tape"></div>
    <span class="cat blk">${escHtml(catLabel)}</span>
    <h2 class="marker">${escHtml(data.name)}</h2>
    ${excerptHtml}
    ${addrHtml}
  </div>
  <div class="url">PATRICK'S LIST</div>
</section>`
  return htmlDoc(css, body)
}

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
