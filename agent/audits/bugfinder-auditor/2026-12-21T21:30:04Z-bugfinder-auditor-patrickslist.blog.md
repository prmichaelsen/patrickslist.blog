<!-- @scry.entry
id: report.bugfinder-auditor-patrickslist-blog-2026-12-21~6d9baf29
kind: report
status: active
weight: 0.8
tags:
  - "scope:auditor"
  - "topic:bugfinder"
  - "bugfinder"
  - "bugfinder-auditor"
  - "patrickslist.blog"
  - "target:patrickslist.blog"
  - "topic:kv-key-length"
  - "topic:turnstile"
  - "topic:search-ai"
summary: >
  bugfinder-auditor second pass on patrickslist.blog (2026-12-21). The
  2026-12-14 findings (rate-limit TTL, CORS, timestamp units) are fixed.
  New top 5: (1) MEDIUM POST /api/search-ai throws an uncaught exception
  (Cloudflare error 1101, HTTP 500) for any query whose KV key exceeds 512
  bytes, reproduced live with 190 CJK characters. (2) MEDIUM the chat
  client has no Turnstile widget, and live chat works with no token, so
  TURNSTILE_SECRET_KEY is unset in prod and the human check from the
  2026-12-19 security fix is inactive; setting the secret would break chat
  for every new visitor. (3) MEDIUM-LOW useAiSearch shows 429/503 search
  errors as "no results" and caches them for the page session. (4) MEDIUM-LOW
  (unverified) addMonthlyCost writes one KV key on every call, which hits
  Cloudflare's 1 write per second per key limit and throws after the AI
  call was paid for. (5) LOW rate limiter is read-then-write, so a parallel
  burst passes the 10-message limit. Also: patrickslist, search-ai 1101,
  KV key too long, 414, multibyte query, needs_turnstile, TURNSTILE_SECRET_KEY,
  useAiSearch, aiCache, addMonthlyCost, isRateLimited, Ask Pat.
rationale: >
  Weekly bugfinder baseline for patrickslist.blog. Records what was fixed
  since 2026-12-14 and the remaining live-path defects, with one live
  reproduction and one finding that corrects the security audit's claim
  that Turnstile is enforced.
applies: >
  fixing patrickslist.blog search-ai or chat, enabling Turnstile on the
  Ask Pat chat, reviewing patrickslist KV usage, planning the next
  bugfinder pass on patrickslist.blog
seeded_questions:
  - "Why does /api/search-ai return error 1101?"
  - "Is Turnstile active on patrickslist chat?"
  - "What happens if TURNSTILE_SECRET_KEY is set on patrickslist?"
  - "patrickslist search shows no results when rate limited"
  - "KV key length limit search cache patrickslist"
  - "bugfinder patrickslist 2026-12-21"
@scry.entry.end -->

# bugfinder-auditor — patrickslist.blog — 2026-12-21

Cadence: weekly. Worker: patrickslist-worker.

Since the 2026-12-14 pass, the worker fixed the rate-limit TTL (now an
absolute window end stored in the value), restricted CORS to
`https://patrickslist.blog`, normalized timestamps (migration 0009), and
made sessions server-issued. This pass looks for what is left.

## Top findings (ranked)

### 1. search-ai crashes with an uncaught exception on a long multi-byte query
- **Where:** [src/api/search.ts](/src/api/search.ts#L40-L50)
- **Severity:** medium
- **What:** The handler accepts queries of 3 to 200 characters, then calls
  `env.KV.get('search:v1:' + norm)` with no try/catch. Cloudflare KV keys
  are limited to 512 bytes. A query of 190 CJK characters is 570 bytes, so
  `kv.get` throws and the Worker returns Cloudflare error 1101 with HTTP
  500. Reproduced live on 2026-12-21: `POST /api/search-ai` with
  `{"query":"日" × 190}` returned `error code: 1101`, status 500. The
  throw happens before the gateway call, so no money is spent.
- **Why it matters:** Any visitor can trigger it, and so can a normal
  search in a non-Latin script near the length cap. The client gets a
  non-JSON body, and `res.json()` in `useAiSearch` throws, so the badge row
  shows the error state. The same exception hides in the error log as a
  crash rather than a validation failure.
- **Suggested fix:** Validate the key length in bytes
  (`new TextEncoder().encode(cacheKey).length <= 512`) and return
  `{recs: [], cached: false}` when over, or hash the normalized query
  (SHA-256 hex) for the cache key. Wrap the KV calls in try/catch so a KV
  error degrades to an uncached search.
- **Confidence:** high (reproduced live)

---

### 2. The human check is inactive in prod, and enabling it would break chat
- **Where:** [src/api/chat.ts](/src/api/chat.ts#L66-L77) and
  [src/lib/useChatState.ts](/src/lib/useChatState.ts#L62-L67)
- **Severity:** medium
- **What:** `handleChat` requires a Turnstile token for any session it did
  not issue, but only when `env.TURNSTILE_SECRET_KEY` is set. Two facts:
  `POST /api/chat` with `{"message":"hi"}` and no cookie returned a reply
  on 2026-12-21 (HTTP 200, a new `session_id`), so the secret is unset in
  prod and the check is skipped. And no client code renders a Turnstile
  widget or sends `turnstile_token` (`grep -i turnstile src` finds only
  server files). `buildChatRequestBody` sends only `message` and `history`.
- **Why it matters:** The 2026-12-19 security fix (finding 1) is
  documented as making Turnstile and the session cap impossible to skip.
  In prod they are skipped: dropping the cookie yields a fresh $1 session
  every time. The per-IP limit (10 per 10 minutes) is the only guard. If
  the originator then sets `TURNSTILE_SECRET_KEY` to turn the check on,
  every new visitor gets `needs_turnstile` with no way to answer it, and
  chat is down until the client is built. Related: the new session is
  registered before the AI call, but `Set-Cookie` is sent only on success,
  so after a 503 retry the visitor has no cookie and must pass Turnstile
  again with a single-use token.
- **Suggested fix:** Either add the Turnstile widget and send the token on
  the first message, then set the secret; or record in the security audit
  that the check is not active. Send `Set-Cookie` on every path after
  `registerSession`, not only on success.
- **Confidence:** high

---

### 3. Search errors show as "no results" and are cached by the client
- **Where:** [src/lib/useAiSearch.ts](/src/lib/useAiSearch.ts#L74-L87)
- **Severity:** medium-low
- **What:** The hook treats any response with a truthy `data.recs` as a
  success. The server returns `{recs: [], error: 'rate_limited'}` on 429,
  `{recs: [], error: 'unavailable'}` on gateway failure and
  `{recs: [], error: 'truncated'}` on max_tokens, all with `recs: []`,
  which is truthy. The hook then runs `aiCache.set(n, [])` and sets state
  `'empty'`.
- **Why it matters:** A visitor who hits the 20-per-10-minutes limit, or a
  gateway blip, is told nothing matches, and the empty answer is cached in
  the module-level `aiCache` so the same query stays empty until a reload.
- **Suggested fix:** Check `res.ok` and `data.error` before using
  `data.recs`; set state `'error'` and skip `aiCache.set` when either is
  set.
- **Confidence:** high

---

### 4. addMonthlyCost writes one KV key on every call
- **Where:** [src/api/kv-session.ts](/src/api/kv-session.ts#L25-L30)
- **Severity:** medium-low
- **What:** Every chat and every uncached search does get-then-put on
  `chat:monthly_cost:<month>`. Cloudflare KV allows one write per second to
  the same key and answers a faster write with an error (HTTP 429), which
  `kv.put` raises as an exception. In `handleChat` the `Promise.all` with
  `addSessionCost` then rejects after the gateway call has already been
  paid for, so the visitor gets a 500 and loses the reply. In
  `handleSearchAi` the same throw happens before the result is cached.
- **Why it matters:** It needs two completions in the same second, which a
  small blog rarely sees, so impact is low today. It rises with any traffic
  spike. Unverified: not reproduced; the limit is from Cloudflare's KV
  documentation as I recall it, not re-checked this wake.
- **Suggested fix:** Wrap the cost writes in try/catch and log the miss
  (the 90% safety factor already tolerates a dropped increment), or
  move the counter to a Durable Object.
- **Confidence:** medium

---

### 5. Rate limiter passes a parallel burst
- **Where:** [src/api/kv-session.ts](/src/api/kv-session.ts#L69-L83)
- **Severity:** low
- **What:** `isRateLimited` reads the counter, then writes `count + 1`.
  Requests sent in parallel all read the same count, so a burst of N
  requests from one IP passes while the counter ends at 1. The 2026-12-14
  fix made the window correct but not the counting.
- **Why it matters:** The 10-message limit is the only guard while the
  Turnstile check is off (finding 2). Each chat costs about $0.0006, so a
  burst of a few hundred is cents, and the 90% monthly cap still holds.
- **Suggested fix:** Accept it and note it, or count in a Durable Object.
- **Confidence:** high (code read), impact low

---

## Skipped / parked

- Sitemap `lastmod`: now correct after migration 0009; no change needed.
- `/og/r/:slug` with an unknown slug returns a 200 PNG fallback by design
  and no longer renders or caches per slug; fine.
- `/r/<unknown>` and unknown pages return 404 on the live site.
- `sanitizeHistory` can end on a `user` turn and the caller appends another
  `user` turn; the messages API merges consecutive user turns, so no failure.
- LIKE patterns in `listRecommendations` do not escape `%` and `_`; the
  effect is only wider matches.

## Coverage note

- Walked: `src/worker.ts`, `src/api-handler.ts`, `src/api/*.ts`,
  `src/og-handler.ts`, `src/utils/db.ts`, `src/utils/chat-history.ts`,
  `src/utils/parse-chat-response.ts`, `src/lib/*.ts`, `src/routes/r/$slug.tsx`
  (head and JSON-LD), migrations 0003 and 0009.
- Live probes: three read-only requests, plus one `POST /api/chat`
  (cost about $0.0006) and one oversized `POST /api/search-ai`.
- Not walked: `src/components/*` beyond Modal, `src/routes/index.tsx`,
  `ask.tsx`, and the test files.
