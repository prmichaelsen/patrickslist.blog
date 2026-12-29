/**
 * Tag synonym map for search expansion.
 *
 * Keys are canonical tags or query words. Values are arrays of synonyms that
 * expand to the same search surface. Expansion is bidirectional: when
 * indexing a rec, every tag's synonyms are added to the searchable text; when
 * processing a query, every word's synonyms are added to the query terms.
 *
 * Keep this list flat — no nesting, no logic. The goal is "close enough"
 * recall, not semantic completeness.
 */

export const SYNONYMS: Record<string, string[]> = {
  // Outdoor / hiking
  hike:        ['hiking', 'trail', 'trails', 'outdoors', 'nature', 'walk', 'walking'],
  hiking:      ['hike', 'trail', 'trails', 'outdoors', 'nature', 'walk'],
  trail:       ['trails', 'hike', 'hiking', 'outdoors', 'nature'],
  trails:      ['trail', 'hike', 'hiking', 'outdoors', 'nature'],
  outdoors:    ['outdoor', 'nature', 'hike', 'hiking', 'trail'],
  outdoor:     ['outdoors', 'nature', 'hike', 'hiking', 'trail'],
  nature:      ['outdoors', 'outdoor', 'hike', 'hiking', 'trail'],

  // Drinks / bars
  bar:         ['bars', 'drinks', 'beer', 'dive', 'cocktails', 'pub', 'nightlife'],
  bars:        ['bar', 'drinks', 'beer', 'dive', 'cocktails', 'pub'],
  drinks:      ['bar', 'bars', 'beer', 'cocktails', 'nightlife'],
  beer:        ['bar', 'bars', 'drinks', 'microbrewery', 'brewery', 'dive'],
  dive:        ['dive-bar', 'bar', 'bars', 'neighborhood-bar'],
  'dive-bar':  ['dive', 'bar', 'bars', 'neighborhood-bar'],
  cocktails:   ['bar', 'bars', 'drinks', 'nightlife'],
  pub:         ['bar', 'bars', 'irish-pub', 'neighborhood-bar'],
  nightlife:   ['bar', 'bars', 'drinks', 'club', 'dance'],

  // Coffee
  coffee:      ['cafe', 'study', 'work', 'wifi', 'coffeehouse', 'espresso'],
  cafe:        ['coffee', 'study', 'work', 'coffeehouse'],
  study:       ['coffee', 'cafe', 'work', 'work-friendly', 'study-spot', 'wifi'],
  'study-spot': ['study', 'coffee', 'cafe', 'work-friendly'],
  'work-friendly': ['study', 'cafe', 'coffee', 'study-spot'],

  // Food generic
  food:        ['eat', 'dinner', 'lunch', 'restaurant', 'eats', 'bite'],
  eat:         ['food', 'dinner', 'lunch', 'restaurant', 'eats'],
  dinner:      ['food', 'eat', 'restaurant'],
  lunch:       ['food', 'eat', 'restaurant'],
  restaurant:  ['food', 'eat', 'dinner', 'lunch'],
  'late-night': ['late', 'midnight', 'open-late', 'after-hours'],
  'cheap-eats': ['cheap', 'affordable', 'budget', 'cheap-eats'],
  cheap:       ['cheap-eats', 'affordable', 'budget'],

  // Pizza
  pizza:       ['pizza', 'pie', 'slice', 'pizzeria'],

  // Mexican / burritos
  mexican:     ['tacos', 'burritos', 'burrito', 'mexican-food', 'tex-mex'],
  burritos:    ['burrito', 'mexican', 'tacos', 'mexican-food'],

  // Middle Eastern / halal
  halal:       ['halal-food', 'middle-eastern', 'falafel', 'shawarma'],
  'middle-eastern': ['halal', 'falafel', 'shawarma', 'mediterranean'],
  falafel:     ['halal', 'middle-eastern', 'vegetarian'],
  mediterranean: ['middle-eastern', 'halal', 'greek'],

  // Vegetarian / vegan
  vegetarian:  ['vegan', 'veggie', 'plant-based', 'meat-free'],
  vegan:       ['vegetarian', 'veggie', 'plant-based', 'meat-free'],

  // Music / shows
  music:       ['live-music', 'concert', 'show', 'band', 'venue', 'live'],
  'live-music': ['music', 'concert', 'show', 'band', 'venue', 'live'],
  concert:     ['live-music', 'music', 'show', 'venue'],
  show:        ['live-music', 'music', 'concert', 'venue'],
  venue:       ['live-music', 'concert', 'music', 'entertainment'],

  // Karaoke
  karaoke:     ['karaoke', 'singing', 'live-band-karaoke'],

  // Dance / club
  dance:       ['club', 'edm', 'dancing', 'nightlife', 'bar'],
  club:        ['dance', 'edm', 'nightlife', 'bar'],

  // Board games
  'board-games': ['board-game', 'games', 'tabletop', 'game-cafe'],
  games:       ['board-games', 'tabletop', 'game-cafe'],

  // Date night
  'date-night': ['date', 'romantic', 'couples'],

  // Thrift / shopping
  thrift:      ['thrift-store', 'secondhand', 'vintage', 'resale'],
  vintage:     ['thrift', 'secondhand', 'resale', 'thrift-store'],

  // Open mic
  'open-mic':  ['open-mic-night', 'open-mike', 'acoustic', 'music', 'live-music'],
}

/**
 * Expand a single string (tag or query word) to include its synonyms.
 * Returns the original plus all synonyms.
 */
export function expandTerm(term: string): string[] {
  const lower = term.toLowerCase().trim()
  const syns  = (Object.hasOwn(SYNONYMS, lower) ? SYNONYMS[lower] : [])
  return [lower, ...syns]
}

/**
 * Expand an array of tags (for indexing a rec).
 * Deduplicates the result.
 */
export function expandTags(tags: string[]): string[] {
  const seen = new Set<string>()
  for (const tag of tags) {
    for (const t of expandTerm(tag)) {
      seen.add(t)
    }
  }
  return Array.from(seen)
}

/**
 * Expand a query string's words for Fuse search.
 * Returns a string with all original + synonym words included.
 */
export function expandQuery(query: string): string {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const expanded = new Set<string>()
  for (const word of words) {
    for (const t of expandTerm(word)) {
      expanded.add(t)
    }
  }
  return Array.from(expanded).join(' ')
}
