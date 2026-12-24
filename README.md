# patrickslist.blog

Patrick's list of favorite places near Priest & University in Tempe, AZ.
Built on TanStack Start SSR + Cloudflare Workers + D1 + KV.

## HTTP endpoints

Handled in `src/worker.ts` and `src/api-handler.ts`:

| Route                           | Method | What it does                                   |
|---------------------------------|--------|------------------------------------------------|
| `/api/health`                   | GET    | `{ok, db}` after a `SELECT 1` on D1            |
| `/api/recommendations`          | GET    | list; filters `category`, `tag`, `q`           |
| `/api/recommendations/:slug`    | GET    | one place                                      |
| `/api/categories`               | GET    | categories with counts                         |
| `/api/chat`                     | POST   | Ask Pat (costs money; see caps below)          |
| `/api/search-ai`                | POST   | AI search (costs money; see limits below)      |
| `/api/admin/og-regen`           | POST   | delete a cached OG image; needs `WRITE_TOKEN`  |
| `/og/*`, `/og-render/*`         | GET    | share images (next section)                    |
| `/sitemap.xml`, `/robots.txt`   | GET    | built from D1 / static                         |

## Secrets, caps and rate limits

Worker secrets and vars (`worker-configuration.d.ts`):

- `GATEWAY_TOKEN` — token for the AI gateway at `gateway.reflecttech.ai`.
- `CHAT_ENABLED` — `1` turns on `/api/chat`; anything else disables it.
- `MONTHLY_SPEND_CAP_USD` — monthly AI cap; default $50
  (`DEFAULT_MONTHLY_CAP` in `src/api/constants.ts`). Enforced at 90% of
  the cap because KV cannot do atomic increments.
- `TURNSTILE_SECRET_KEY` — server side of Cloudflare Turnstile. The
  site key is public and lives in `src/lib/turnstile.ts`.
- `WRITE_TOKEN` — bearer token for admin endpoints.
- `GOOGLE_MAPS_KEY` — place maps embed.

Limits the code enforces (keep them when changing the AI paths):

- Ask Pat: a visitor with no server-issued session must pass an
  invisible Turnstile check; the server answers `400 needs_turnstile`
  until a token arrives.
- $1 per anonymous session (`SESSION_CAP`).
- AI search: 20 uncached searches per IP per 10 minutes
  (`SEARCH_RL_LIMIT`); results cached 24 hours in KV.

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
subcommands and runs no SQL of its own. The script builds the SQL
itself, with values escaped by `esc()` in
`src/utils/places-check-helpers.ts`. The track never deploys code.

## Code structure

```
src/
  api/            per-route API handlers (chat.ts, search.ts)
                  + shared helpers (gateway.ts, kv-session.ts, constants.ts,
                  outdoors-guidance.ts, http.ts, spend-guard.ts,
                  rec-context.ts)
  api-handler.ts  /api/* router — health, recommendations and categories
                  inline (D1 queries); chat and search delegate to src/api/
  components/     one React component per file (PascalCase.tsx)
                  AiBadgeRow  — AI search badge row
                  Chat        — floating / docked chat panel (Ask Pat)
                  Composer    — chat message input + send button
                  HomeHero    — large rotated heading on home page
                  Layout      — page wrapper + header
                  MessageList — chat message list with auto-scroll
                  Modal       — generic overlay (mobile sheet / desktop modal)
                  PanelResizeHandle — drag handle of the docked chat panel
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
                  turnstile.ts      — Turnstile widget loader + token fetch
                  useAiSearch.ts    — AI search hook (debounce, cache, state)
                  useChatState.ts   — chat state hook (send, persist, new chat)
                  usePanelResize.ts — docked panel width (drag, keys, storage)
                  useRecOverlay.ts  — rec detail overlay opened from chat
  routes/         file-based routes — thin: loader, head/meta, component composition
  utils/          shared server + edge helpers: db, seo, types, serverFns,
                  chat-history, parse-chat-response, places-check-helpers,
                  modal-lock, modal-focus, motion
  data/           static data (synonyms, seed content)
  styles/         CSS (styles.css + component-area partials)
```

Rules:
- Route files compose; they don't define. No icons, label maps, helpers, or
  sub-components inside a route file.
- One definition per thing — search before writing, extract on second use.
- Files stay under ~250 lines (over 300 needs a reason).
- Never rewrite a large file in one write call — extract piece by piece.
