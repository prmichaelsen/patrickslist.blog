<!-- @scry.entry
id: internal.patrickslist-roadmap~b6e42e40
kind: internal
status: active
weight: 0.6
tags:
  - "scope:patrickslist"
  - "patrickslist"
  - "topic:roadmap"
  - "roadmap"
  - "patrickslist.blog"
summary: >
  Open roadmap items for patrickslist.blog — improvements or additions
  that are documented aspirationally but not yet built. Distinct from
  the README which describes the current system. Items here describe the
  gap. Also: patrickslist roadmap, open items, todo, backlog, regen-og.sh.
rationale: >
  Provides a canonical place for aspirational items that the docs already
  reference but the code does not yet implement. docdrift-auditor
  populates this when it determines the docs should take priority over
  the current code state.
applies: >
  reviewing patrickslist.blog open items, triaging roadmap, finding gaps
  between docs and implementation
seeded_questions:
  - "patrickslist.blog roadmap"
  - "patrickslist open items"
  - "patrickslist backlog"
@scry.entry.end -->

# patrickslist.blog — Roadmap

Aspirational items whose docs reference them but whose code does not yet
implement them. Each entry carries the source of the reference and the
work needed to close the gap.

---

## Open

### Create scripts/regen-og.sh

**Source:** `src/og-handler.ts` line 228 — JSDoc comment reads:
"Or use the helper script: scripts/regen-og.sh"

**Gap:** The script does not exist. Only `scripts/places-check.mjs`
is present under `scripts/`.

**What to build:** A shell script wrapping the `og-regen` admin curl
command for convenience. Minimal form:

```bash
#!/usr/bin/env bash
# Usage: scripts/regen-og.sh <slug> <updated_at>
# Deletes the KV cache entry for a place card so the next
# /og/r/:slug request re-renders via Browser Rendering.
#
# Requires WRITE_TOKEN in env or as first positional arg.
# Example: ./scripts/regen-og.sh chino-bandido 1733920800

set -euo pipefail
SLUG="${1:?slug required}"
V="${2:?updated_at required}"
TOKEN="${WRITE_TOKEN:-${3:?WRITE_TOKEN env or 3rd arg required}}"

curl -fsS -X POST https://patrickslist.blog/api/admin/og-regen \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"key\":\"og:v2:r:${SLUG}:${V}\"}"

echo "Invalidated og:v2:r:${SLUG}:${V}"
```

**Filed by:** docdrift-auditor, 2026-12-13 (Finding 5 — docs take
priority over current code state; leave code comment as-is until
script is created).
