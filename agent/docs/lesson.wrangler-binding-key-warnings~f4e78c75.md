<!-- @scry.entry
id: lesson.wrangler-binding-key-warnings~f4e78c75
kind: pattern
status: active
weight: 0.9
tags:
  - "topic:wrangler"
  - "wrangler"
  - "topic:cloudflare-workers"
  - "cloudflare-workers"
  - "topic:bindings"
  - "bindings"
  - "scope:patrickslist"
summary: >
  Wrangler "Unexpected fields" or "unrecognized key" warnings in wrangler.jsonc
  are NOT schema lag — they usually mean the binding key is wrong. The correct
  key for Cloudflare Browser Rendering is "browser" (not "browser_rendering").
  Always verify bindings are present after deploy using a health endpoint or
  curl probe, not just wrangler exit code. A missing binding silently produces
  runtime errors (503, missing env.BROWSER) that only appear in production.
  Also: wrangler binding key, browser_rendering wrong, browser correct,
  wrangler Unexpected fields, verify bindings after deploy, health check
  bindings, CF Browser Rendering, patrickslist OG fix, 2026-12-11.
rationale: >
  patrickslist-worker used "browser_rendering" as the wrangler.jsonc key for the
  Browser Rendering binding. Wrangler warned "Unexpected fields" but the warning
  was dismissed as schema lag. The binding was never wired; production returned
  503 "OG rendering not configured: missing BROWSER binding." Fixed 2026-12-11
  by changing to the correct key "browser".
applies: >
  adding Cloudflare Browser Rendering to wrangler.jsonc, seeing "Unexpected fields"
  wrangler warnings, debugging missing env bindings in Cloudflare Workers,
  writing health check endpoints for Workers, any wrangler.jsonc binding config
seeded_questions:
  - "What is the correct wrangler.jsonc key for Browser Rendering?"
  - "Why is wrangler saying Unexpected fields for my binding?"
  - "How do I verify CF Workers bindings are present after deploy?"
  - "wrangler browser_rendering wrong key"
  - "wrangler binding not wired after deploy"
  - "CF Workers binding missing runtime"
@scry.entry.end -->

# Lesson: Wrangler binding warnings are not schema lag

## The mistake

Used `"browser_rendering": { "binding": "BROWSER" }` in `wrangler.jsonc`.
Wrangler printed `"Unexpected fields: browser_rendering"` on every deploy.
The warning was logged and dismissed as "schema version lag" — the assumption
being that wrangler's schema lags behind the actual CF config spec.

Result: the BROWSER binding was never wired to the Worker. Production
silently returned 503 for every `/og/*` request with the message:

```
OG rendering not configured: missing BROWSER binding.
```

The Worker had no way to signal this at deploy time. It only surfaced
when a crawler (Discord, Facebook) made a real request.

## The fix

The correct wrangler.jsonc key for Cloudflare Browser Rendering is `"browser"`:

```jsonc
// WRONG — wrangler warns "Unexpected fields: browser_rendering"
"browser_rendering": {
  "binding": "BROWSER"
}

// CORRECT — per CF docs (Workers Browser Rendering API)
"browser": {
  "binding": "BROWSER"
}
```

## The rule

**Wrangler "Unexpected fields" warnings are binding config bugs, not
schema lag.** When wrangler warns about an unrecognized top-level key,
treat it as "this binding is not being wired" until proven otherwise.

## Verify bindings after deploy

Deploy exit code 0 does not mean all bindings are present. Add a health
endpoint that inspects `env` and reports which bindings are wired:

```ts
// GET /api/health
export async function handleHealth(env: Env): Promise<Response> {
  return Response.json({
    ok:       true,
    db:       env.DB       ? 'ok' : 'missing',
    kv:       env.KV       ? 'ok' : 'missing',
    browser:  env.BROWSER  ? 'ok' : 'missing',
    assets:   env.ASSETS   ? 'ok' : 'missing',
  })
}
```

After every deploy that touches `wrangler.jsonc` bindings, probe the
health endpoint before calling the work done:

```bash
curl -s https://patrickslist.blog/api/health | jq
```

Expected output after correct Browser Rendering config:
```json
{ "ok": true, "db": "ok", "kv": "ok", "browser": "ok", "assets": "ok" }
```

## Cloudflare binding key reference

| Binding type              | wrangler.jsonc key      |
|---------------------------|-------------------------|
| D1 database               | `d1_databases` (array)  |
| KV namespace              | `kv_namespaces` (array) |
| Browser Rendering         | `browser`               |
| Workers Assets            | `assets`                |
| R2 bucket                 | `r2_buckets` (array)    |
| Durable Objects           | `durable_objects`       |
| AI (Workers AI)           | `ai`                    |
| Queues (producer)         | `queues.producers`      |

The "Unexpected fields" warning names the bad key — that name is exactly
what needs to be corrected.
