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
- `CHAT_ENABLED` — `1` turns on `/api/chat` and `/api/search-ai`; anything
  else disables both.
- `MONTHLY_SPEND_CAP_USD` — monthly AI cap; default $50
  (`DEFAULT_MONTHLY_CAP` in `src/api/constants.ts`). Enforced at 90% of
  the cap because calls already in flight are still paid for. Spend is
  counted in the D1 table `ai_spend` (keys `month:YYYY-MM` and
  `session:<id>`), not in KV.
- `TURNSTILE_SECRET_KEY` — server side of Cloudflare Turnstile. The
  site key is public and lives in `src/lib/turnstile.ts`.
- `WRITE_TOKEN` — bearer token for admin endpoints.
- `GOOGLE_MAPS_KEY` — place maps embed.

Limits the code enforces (keep them when changing the AI paths):

- Ask Pat: a visitor with no server-issued session must pass an
  invisible Turnstile check; the server answers `400 needs_turnstile`
  until a token arrives.
- Ask Pat: 10 messages per IP per 10 minutes.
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
# Place page (slug = chino-bandido). updated_at is in milliseconds; read it
# from /api/recommendations/<slug>. The reply says "deleted" even when no
# such key exists.
curl -X POST https://patrickslist.blog/api/admin/og-regen \
  -H "Authorization: Bearer <WRITE_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"key":"og:v2:r:chino-bandido:1798452719136"}'
```

`scripts/regen-og.sh <slug> <updated_at>` does the same, with `WRITE_TOKEN`
from the environment.

**Rate limit:** KV is cache-first. Crawlers that repeatedly hit `/og/*`
get the cached PNG after the first render — no per-request puppeteer cost.

**Pricing (2026-12-11):** Cloudflare Browser Rendering free tier is 10 hr/month
on Workers Paid plan. At ~40 places × 1 initial render + occasional
edits ≈ under 50 renders/month, well within free tier.

## Place audit + weekly checker

The `place_audit` table (migration 0008) records every change to a
recommendation made by the weekly place checker, or by a migration that
corrects a place. It is append-only — never delete rows.

Columns: `id` (ULID-like), `place` (slug), `field`
(`external_url` | `hours_json` | `status` | `closure_flag` | `address` |
`lat_lng`), `old`, `new`,
`source_url`, `source_excerpt`, `fetched_at`, `written_by`,
`created_at`.

`scripts/places-check.mjs` is the **only write path** for the checker.
It writes the audit row, then the place (two separate calls). If the second
call fails, the place is unchanged: run the command again.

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
  --source-excerpt-file /tmp/excerpt.txt \
  [--local]
```

**Update hours:**
```bash
node scripts/places-check.mjs set-hours <slug> \
  '{"mon":"7am-9pm","tue":"7am-9pm","wed":"7am-9pm","thu":"7am-9pm","fri":"7am-9pm","sat":"8am-9pm","sun":"8am-9pm"}' \
  --source-url <place-website> \
  --source-excerpt-file /tmp/excerpt.txt \
  [--local]
```

**Flag a possible closure (no data change, audit only):**
```bash
node scripts/places-check.mjs flag-closure <slug> \
  --source-url <source-page> \
  --source-excerpt-file /tmp/excerpt.txt \
  [--local]
```

The weekly checker track (`patrickslist-validator`) calls these
subcommands and runs no SQL of its own. The script builds the SQL
itself, with values escaped by `esc()` in
`scripts/places-check-lib.mjs`. The track never deploys code.

## Code structure

```
src/
  api/            per-route API handlers (chat, search) and their helpers
  api-handler.ts  /api/* router — health, recommendations and categories
                  inline (D1 queries); chat and search delegate to src/api/
  components/     one React component per file (PascalCase.tsx)
  lib/            client-side logic and React hooks (chat state, search,
                  focus, Turnstile)
  routes/         file-based routes — thin: loader, head/meta, component
                  composition
  utils/          shared server and edge helpers (db, seo, types, server
                  functions, dates)
  data/           search synonyms (place data lives in migrations/)
  index.css       all the CSS
```

The home list's search text and category live in the URL
(`/?q=pizza&category=food`), written by `lib/useListFilter.ts`, so they survive
Back, a reload and a shared link.

In that search, typed words of five letters or more may be misspelled, shorter
words must appear as typed, and synonyms must appear as whole words
(`lib/search.ts`).

`index.css` is over the 300-line limit on purpose: it is one design-system
sheet whose rule order matters, and the CSS tests in `tests/` inject it whole.
Look in `lib/` and `utils/` before writing a helper.

Rules:
- Route files compose; they don't define. No icons, label maps, helpers, or
  sub-components inside a route file.
- One definition per thing — search before writing, extract on second use.
- Files stay under ~250 lines (over 300 needs a reason).
- Never rewrite a large file in one write call — extract piece by piece.
