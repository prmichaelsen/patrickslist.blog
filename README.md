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

**Enabling Browser Rendering:**
1. Cloudflare Dashboard → Workers & Pages → `patrickslist-blog`
2. Settings → Bindings → Add binding
3. Type: Browser Rendering, Variable name: `BROWSER`
4. Save and redeploy

Until enabled, `/og/*` returns HTTP 503 with instructions.
Static tags (title, description) and og:image URL are live immediately.

**Force-regen a cached image:**
```bash
# Delete the KV entry so the next request re-renders
curl -X POST https://patrickslist.blog/api/admin/og-regen \
  -H "Authorization: Bearer <WRITE_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"key":"og:v1:home"}'

# Place page (slug = chino-bandido, updated_at = 1733920800)
curl -X POST https://patrickslist.blog/api/admin/og-regen \
  -H "Authorization: Bearer <WRITE_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"key":"og:v1:r:chino-bandido:1733920800"}'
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
(`external_url` | `hours_json` | `closure_flag`), `old`, `new`,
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
