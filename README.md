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
