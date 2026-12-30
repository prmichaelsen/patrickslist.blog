#!/usr/bin/env bash
# @scry.entry
# id: code.patrickslist-regen-og~c7bd206f
# kind: code
# status: active
# weight: 0.3
# tags: ["topic:patrickslist", "patrickslist", "topic:og-image", "og-image"]
# summary: >
#   Delete the cached share image of one place so the next /og/r/<slug> request
#   renders it again. Also: regen-og.sh, og-regen, force regen, stale card.
# applies: refreshing a stale patrickslist share image
# seeded_questions:
#   - "How do I force a place's share image to render again?"
#   - "regen og image patrickslist"
# @scry.entry.end
#
# Usage: WRITE_TOKEN=... scripts/regen-og.sh <slug> <updated_at-in-ms>
# Read updated_at from https://patrickslist.blog/api/recommendations/<slug>.
set -euo pipefail

slug="${1:?slug required}"
v="${2:?updated_at (milliseconds) required}"
: "${WRITE_TOKEN:?set WRITE_TOKEN in the environment}"
[[ "$slug" =~ ^[a-z0-9-]+$ && "$v" =~ ^[0-9]+$ ]] || { echo "bad slug or updated_at" >&2; exit 2; }

# The token goes through a file descriptor so it does not show in `ps`.
curl -fsS -X POST https://patrickslist.blog/api/admin/og-regen \
  -H @<(printf 'Authorization: Bearer %s\n' "$WRITE_TOKEN") \
  -H "Content-Type: application/json" \
  -d "{\"key\":\"og:v2:r:${slug}:${v}\"}"
echo
