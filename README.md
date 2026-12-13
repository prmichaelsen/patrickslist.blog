# patrickslist.blog

Patrick's list of favorite places near Priest & University in Tempe, AZ.
Built on TanStack Start SSR + Cloudflare Workers + D1 + KV.

## OG share images

Share images are generated via Cloudflare Browser Rendering and cached
in KV for 30 days. Place page images are version-keyed by `updated_at`
so edits automatically produce fresh images.

**Endpoints:**
- `GET /og/home` — home card PNG
- `GET /og/r/:slug?v=:updated_at` — place card PNG
- `GET /og-render/home` — HTML card for preview / debugging
- `GET /og-render/r/:slug` — HTML card for preview / debugging

**Browser Rendering binding:**
Declared in `wrangler.jsonc` as `"browser": {"binding": "BROWSER"}` —
deploys automatically with the Worker. No manual dashboard step needed.
If the binding is somehow absent at runtime, `/og/*` falls back to the
static home PNG rather than returning an error.

**Force-regen a cached image:**
```bash
# Delete the KV entry so the next request re-renders
# Place page (slug = chino-bandido, updated_at = 1733920800)
curl -X POST https://patrickslist.blog/api/admin/og-regen \
  -H "Authorization: Bearer <WRITE_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"key":"og:v2:r:chino-bandido:1733920800"}'
```

**Rate limit:** KV is cache-first. Crawlers that repeatedly hit `/og/*`
get the cached PNG after the first render — no per-request puppeteer cost.

**Pricing (2026-12-11):** Cloudflare Browser Rendering free tier is 10 hr/month
on Workers Paid plan. At ~40 places × 1 initial render + occasional
edits ≈ under 50 renders/month, well within free tier.

## Place audit + weekly checker

The `place_audit` table (migration 0008) records every change to a
recommendation made by the weekly place checker. It is append-only —
never delete rows.

Columns: `id` (ULID-like), `place` (slug), `field`
(`external_url` | `hours_json` | `status` | `closure_flag`), `old`, `new`,
`source_url`, `source_excerpt`, `fetched_at`, `written_by`,
`created_at`.

`scripts/places-check.mjs` is the **only write path** for the checker.
It updates D1 and writes the audit row in the same statement batch.

**Prerequisites:** `wrangler` on `PATH`; Cloudflare credentials in env
(`CLOUDFLARE_API_KEY` + `CLOUDFLARE_EMAIL`) or via `wrangler login`.

**List published places:**
```bash
# Remote
node scripts/places-check.mjs list

# Local dev DB
node scripts/places-check.mjs list --local
```

**Update a website link:**
```bash
node scripts/places-check.mjs set-link <slug> <new-url> \
  --source-url <page-you-fetched> \
  --source-excerpt "New domain shown on their About page" \
  [--local]
```

**Update hours:**
```bash
node scripts/places-check.mjs set-hours <slug> \
  '{"mon":"7am-9pm","tue":"7am-9pm","wed":"7am-9pm","thu":"7am-9pm","fri":"7am-9pm","sat":"8am-9pm","sun":"8am-9pm"}' \
  --source-url <place-website> \
  --source-excerpt "Hours as listed on their Contact page" \
  [--local]
```

**Flag a possible closure (no data change, audit only):**
```bash
node scripts/places-check.mjs flag-closure <slug> \
  --source-url <source-page> \
  --source-excerpt "Marked permanently closed on Yelp as of 2026-12-11" \
  [--local]
```

The weekly checker track (`patrickslist-validator`) calls these
subcommands. It never runs raw SQL or deploys code.

## Code structure

```
src/
  api/            per-route API handlers (chat.ts, search.ts)
                  + shared helpers (gateway.ts, kv-session.ts, constants.ts)
  api-handler.ts  thin dispatcher — imports from src/api/, delegates
  components/     one React component per file (PascalCase.tsx)
                  AiBadgeRow  — AI search badge row
                  Chat        — floating / docked chat panel (Ask Pat)
                  Composer    — chat message input + send button
                  HomeHero    — large rotated heading on home page
                  Layout      — page wrapper + header
                  MessageList — chat message list with auto-scroll
                  Modal       — generic overlay (mobile sheet / desktop modal)
                  RecCard     — recommendation card
                  RecDetail   — recommendation detail panel (used in chat)
                  RecGrid     — results card grid
                  SearchControls — search input + category filter buttons
                  SiteFooter  — site footer, rendered once from Layout on all
                                Layout-wrapped pages (/, /r/$slug, /about).
                                Not rendered on /ask (full-screen layout).
  lib/            pure client-side logic + React hooks
                  chat-render.tsx   — text rendering helpers, example badges
                  chat-storage.ts   — localStorage types, load/save helpers
                  search.ts         — Fuse.js index builder + search runner
                  useAiSearch.ts    — AI search hook (debounce, cache, state)
                  useChatState.ts   — chat state hook (send, persist, new chat)
  routes/         file-based routes — thin: loader, head/meta, component composition
  utils/          shared server + edge helpers (db, seo, types, chat-history, …)
  data/           static data (synonyms, seed content)
  styles/         CSS (styles.css + component-area partials)
```

Rules:
- Route files compose; they don't define. No icons, label maps, helpers, or
  sub-components inside a route file.
- One definition per thing — search before writing, extract on second use.
- Files stay under ~250 lines (over 300 needs a reason).
- Never rewrite a large file in one write call — extract piece by piece.
