# Patrick's List — 20 style variations (mock brief)

Originator, 2026-12-11, verbatim: "generate 20 fresh style variations
on this site. think about what a marketing site might look like, or a
food or travel blog. this looks bland and developery"

The live site is https://patrickslist.blog — a dark navy, rounded-card,
generic-dev-dashboard list of 37 places near Priest & University in
Tempe, AZ. Each mock restyles the home page so it reads like a
designed food/travel publication or brand site, not a dev template.

## Every mock must

- Be one self-contained file `NN-slug.html` in this folder, loading
  `./data.js` (sets `window.RECS`, 37 items: name, slug, category,
  excerpt, address, tags, external_url). Render cards from that data
  with JS. Copy (names, excerpts, addresses, tags) is verbatim.
- Contain exactly the home page: header with "Patrick's List" and an
  "About" link; search input; category filters with counts (All 37,
  Drink 12, Outdoors 9, Food 9, Entertainment 4, Coffee 2, Shopping 1,
  computed from data); the list/grid of all 37 places; a floating
  "Ask Pat" chat button. A hero/masthead line is allowed, using only
  the site's existing line: "Patrick's list of favorite places near
  Priest & University in Tempe, AZ." No other invented marketing
  copy, no notes, no explanation of the style, no style switcher.
- Search and category filters must actually work.
- Be mobile-first (looks right at 390px wide) and still good on
  desktop (wider grid / layout is welcome).
- Form controls (search input) font-size >= 16px (iOS autozoom).
- Icons are inline SVG (Lucide path data or hand-drawn). Never emoji
  or unicode symbols as icons (no ★ ☕ → ✦ etc. as decoration).
- No stock photos and no images of real places (there are no photos
  of these places; fake photos would misrepresent them). Use type,
  color, layout, CSS/SVG illustration, patterns, texture.
- Google Fonts via <link> is allowed. Each mock should commit hard
  to its direction — distinct type, palette, layout and card shape
  from the other 19. Avoid the current look (navy + rounded bordered
  cards + pill chips).

## Self-check

Screenshot each file with Playwright (chromium preinstalled; do not
install) at 390x844 deviceScaleFactor 1, full page off, and look at
it. Fix anything broken, cramped, or illegible before finishing.
