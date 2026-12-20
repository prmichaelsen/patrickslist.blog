/**
 * Curated order for Pat's general outdoors answers.
 *
 * The model picks which outdoors places to lead with, so the order is
 * stated in the system prompt instead of left to chance. Originator,
 * 2026-12-20: Hayden Butte first, then Hole in the Rock, said to be next
 * to the Desert Botanical Garden so a visitor can do both in one day.
 *
 * Source for the pairing: both listings have addresses on N Galvin Pkwy,
 * Phoenix 85008 (625 and 1201), and both sit inside Papago Park
 * (en.wikipedia.org/wiki/Papago_Park, migration 0006_hours.sql).
 */

export const OUTDOORS_LEAD_SLUG = 'hayden-butte'
export const OUTDOORS_NEXT_SLUG = 'hole-in-the-rock'
export const OUTDOORS_PAIR_SLUG = 'desert-botanical-garden'

/**
 * Returns the outdoors rules for the system prompt, or '' when any of the
 * three listings is missing from the list (the rule would name a place
 * the visitor cannot open).
 */
export function outdoorsGuidance(slugs: Iterable<string>): string {
  const have = new Set(slugs)
  if (![OUTDOORS_LEAD_SLUG, OUTDOORS_NEXT_SLUG, OUTDOORS_PAIR_SLUG].every(s => have.has(s))) {
    return ''
  }
  return `
Outdoors order (applies when the visitor asks in general for outdoors, hiking, nature or things to do outside, not for one named place):
- Recommend Hayden Butte (A Mountain), slug ${OUTDOORS_LEAD_SLUG}, first.
- Recommend Hole in the Rock in Papago Park, slug ${OUTDOORS_NEXT_SLUG}, second.
- When you mention Hole in the Rock, say it is right next to the Desert Botanical Garden (slug ${OUTDOORS_PAIR_SLUG}), so they can do both in one day. Only Hole in the Rock and the Garden are in Papago Park; Hayden Butte is in Tempe, so do not say all three are together.
- Include a ref for Hayden Butte, Hole in the Rock and the Desert Botanical Garden.
- Do not state hours, prices or distances for them unless the list gives them.`
}
