/** The recommendation list as text for the AI system prompts. */

import type { Recommendation } from '~/utils/types'

/** One multi-line block per place, for Ask Pat. */
export function chatContext(recs: Recommendation[]): string {
  return recs.map(r =>
    `[${r.category.toUpperCase()}] ${r.name}${r.address ? ` — ${r.address}` : ''}` +
    `\nSlug: ${r.slug}` +
    (r.tags?.length ? `\nTags: ${r.tags.join(', ')}` : '') +
    (r.excerpt  ? `\nSummary: ${r.excerpt}` : '') +
    (r.body_md  ? `\nNotes: ${r.body_md.slice(0, 300)}` : ''),
  ).join('\n\n')
}

/** A denser line per place, for AI search. */
export function searchContext(recs: Recommendation[]): string {
  return recs.map(r =>
    `Slug: ${r.slug} | ${r.category.toUpperCase()} | ${r.name}` +
    (r.address ? ` — ${r.address}` : '') +
    (r.excerpt  ? ` | ${r.excerpt}` : '') +
    (r.tags?.length ? ` | Tags: ${r.tags.join(', ')}` : '') +
    (r.body_md  ? `\n  Notes: ${r.body_md.slice(0, 200)}` : ''),
  ).join('\n')
}
