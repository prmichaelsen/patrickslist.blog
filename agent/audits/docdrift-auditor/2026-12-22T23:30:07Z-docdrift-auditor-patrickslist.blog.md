<!-- @scry.entry
id: report.docdrift-patrickslist-2026-12-22~1bd9e7e4
kind: report
status: active
weight: 0.6
tags:
  - "scope:docdrift-auditor"
  - "docdrift-auditor"
  - "target:patrickslist.blog"
  - "patrickslist.blog"
  - "topic:audit"
  - "audit"
summary: >
  docdrift-auditor second pass for patrickslist.blog, 2026-12-22. The
  four README fixes from 2026-12-13 hold; regen-og.sh stays on the
  roadmap. Five new findings: README omits the API and non-OG routes,
  omits Turnstile/spend caps/rate limits/env vars, file-size rule is
  broken by Chat.tsx (362 lines), code-structure lists miss
  lib/turnstile.ts and other files, and the "never runs raw SQL" claim
  about the places checker is imprecise. Also: patrickslist, README
  drift, api endpoints undocumented, Turnstile, MONTHLY_SPEND_CAP_USD,
  Chat.tsx line count, places-check.mjs, weekly doc drift audit.
rationale: >
  Weekly doc-drift baseline so the patrickslist worker can fix the
  README against the code and the next audit can compare with it.
applies: >
  updating patrickslist.blog README, fixing doc drift, reviewing
  patrickslist API and secrets documentation
seeded_questions:
  - "patrickslist.blog docdrift audit 2026-12-22"
  - "Which patrickslist README sections are stale?"
  - "patrickslist env vars secrets documented"
@scry.entry.end -->

# docdrift-auditor — patrickslist.blog — 2026-12-22

Second pass. The four findings fixed after the 2026-12-13 audit stay
fixed (og:v2 keys, Browser Rendering note, SiteFooter, `status` enum).
Finding 5 of that audit (`scripts/regen-og.sh` referenced but absent,
`src/og-handler.ts:245`) is still open by design: `agent/roadmap.md`
records the script as planned and says to leave the comment alone.
New findings below.

## Top findings (ranked)

### 1. README documents only the OG endpoints; the app's other routes and the API are undocumented
- **Where:** `README.md` (whole file) vs `src/worker.ts:113-137`,
  `src/api-handler.ts:58-111`
- **Severity:** medium
- **What:** The worker serves `/api/health`, `/api/recommendations`,
  `/api/categories`, `POST /api/chat`, `POST /api/search-ai`,
  `/sitemap.xml` and `/robots.txt`. README lists none of them. The
  `src/api-handler.ts` header comment lists only `chat.ts` and
  `search.ts` and calls the file a "thin router", but health,
  recommendations and categories are handled inline there with D1
  queries (the README says the same: "thin dispatcher").
- **Why it matters:** An agent or operator using README as the route
  map cannot find the cost-bearing endpoints (`/api/chat`,
  `/api/search-ai`) that the CORS comment in `api-handler.ts` says
  need protecting.
- **Suggested fix:** Add an "HTTP endpoints" section to README and
  update the `api-handler.ts` header to list all six API routes.
- **Confidence:** high

### 2. README never mentions Turnstile, the chat spend caps, rate limits or most env vars
- **Where:** `README.md` vs `worker-configuration.d.ts`,
  `src/api/constants.ts:5-25`, `src/lib/turnstile.ts`
- **Severity:** medium
- **What:** `Env` declares `GATEWAY_TOKEN`, `WRITE_TOKEN`,
  `CHAT_ENABLED`, `MONTHLY_SPEND_CAP_USD`, `TURNSTILE_SECRET_KEY` and
  `GOOGLE_MAPS_KEY`. README names only `WRITE_TOKEN`. Behaviour the
  code implements and README omits: Turnstile verification on Ask Pat
  and search, a $50/month default cap (`DEFAULT_MONTHLY_CAP`), a $1
  per-session cap, a 20-per-10-minutes per-IP limit on uncached AI
  search, and the AI gateway at `gateway.reflecttech.ai`.
- **Why it matters:** A deployer reading README does not learn which
  secrets to set or that chat is gated by `CHAT_ENABLED`, and an agent
  has no doc stating the cost limits it must preserve.
- **Suggested fix:** Add a "Secrets, caps and rate limits" section
  listing each `Env` key and the constants above.
- **Confidence:** high

### 3. README's file-size rule is broken by the code it describes
- **Where:** `README.md` "Rules" (`Files stay under ~250 lines (over
  300 needs a reason)`) vs `src/components/Chat.tsx` (362 lines),
  `src/routes/r/$slug.tsx` (262 lines)
- **Severity:** low
- **What:** `Chat.tsx` is over the 300-line hard threshold with no
  stated reason; `$slug.tsx` is over 250. README also says route files
  "compose; they don't define", and `$slug.tsx` has two `<Layout>`
  trees (lines 46 and 182), which suggests inline sub-components.
- **Why it matters:** The README is the stated authority for agents
  working here. A rule the main chat component violates will be
  ignored or cited inconsistently. Either the code or the rule is
  stale.
- **Suggested fix:** Split `Chat.tsx`, or add a one-line exception
  note; check `$slug.tsx` for definitions that belong in components.
- **Confidence:** medium (line counts verified; whether `$slug.tsx`
  defines sub-components was not read in full)

### 4. README code-structure lists omit files that exist
- **Where:** `README.md` "Code structure" vs `src/lib/`, `src/api/`
- **Severity:** low
- **What:** `src/lib/turnstile.ts` is absent from the `lib/` list
  (README lists five files, the directory has six). `src/api/` lists
  `gateway.ts`, `kv-session.ts` and `constants.ts` as helpers but not
  `outdoors-guidance.ts`. `src/utils/` is listed as "db, seo, types,
  chat-history, …" and does not name `modal-lock.ts`, `modal-focus.ts`,
  `motion.ts`, `parse-chat-response.ts` or `serverFns.ts`.
- **Why it matters:** Same failure as the SiteFooter omission fixed
  after the last audit: an agent may re-create a helper that exists.
- **Suggested fix:** Add the missing files with one-line descriptions.
- **Confidence:** high

### 5. README places-checker section says the checker "never runs raw SQL" but the script builds it
- **Where:** `README.md` ("The weekly checker track ... never runs raw
  SQL or deploys code") vs `scripts/places-check.mjs:112-264`
- **Severity:** low
- **What:** The track calls subcommands, so the track itself runs no
  SQL, but the script assembles SQL strings with `esc()` and sends
  them through `wrangler d1 execute`. The sentence reads as a property
  of the system and is only true of the track's instructions.
- **Why it matters:** Readers auditing the write path for injection
  risk will take the sentence as a guarantee. The real protection is
  `esc()` in `src/utils/places-check-helpers.ts` and arg validation.
- **Suggested fix:** Reword to "The track only calls these
  subcommands; the script builds the SQL with escaped values."
- **Confidence:** medium (reading of intent; `esc()` correctness not
  audited here)

## Skipped / parked

- `regen-og.sh` reference in `og-handler.ts`: tracked on roadmap.
- README "Pricing (2026-12-11)" free-tier claim: external fact, not
  checked against Cloudflare's current pricing.
- `src/routes/api/` and `src/routes/category/` are empty directories;
  harmless, not documented.

## Coverage note

Walked: `README.md`, `agent/roadmap.md`, `wrangler.jsonc`,
`worker-configuration.d.ts`, `package.json`, `src/worker.ts`,
`src/api-handler.ts`, `src/api/constants.ts`, `src/og-handler.ts`
(header and regen), `migrations/0008`, `scripts/places-check.mjs`
(grep), directory listings of `src/`. Not walked: component bodies,
`src/lib/*` contents, test files, `agent/design/mocks`.
