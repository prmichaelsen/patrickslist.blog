import type { Recommendation } from './types'

// Every read of published places goes through this file, so "what counts as
// visible" is decided in one place.

type TaggedRow = Recommendation & { tags_csv: string | null }

const SELECT_WITH_TAGS = (columns: string) => `
  SELECT ${columns},
         GROUP_CONCAT(rt.tag) AS tags_csv
  FROM recommendations r
  LEFT JOIN recommendation_tags rt ON rt.recommendation_id = r.id
  WHERE r.status = 'published'
`

function rowToRecommendation(row: TaggedRow): Recommendation {
  return { ...row, tags: row.tags_csv ? row.tags_csv.split(',') : [] }
}

/** Fetch all published recommendations, with their tags. */
export async function listRecommendations(
  db: D1Database,
  opts: { category?: string; tag?: string; q?: string } = {},
): Promise<Recommendation[]> {
  let sql = SELECT_WITH_TAGS('r.*')
  const params: (string | number)[] = []

  if (opts.category) {
    sql += ` AND r.category = ?`
    params.push(opts.category)
  }

  if (opts.q) {
    sql += ` AND (r.name LIKE ? OR r.body_md LIKE ? OR r.excerpt LIKE ?)`
    const pattern = `%${opts.q}%`
    params.push(pattern, pattern, pattern)
  }

  if (opts.tag) {
    sql += ` AND EXISTS (
      SELECT 1 FROM recommendation_tags rt2
      WHERE rt2.recommendation_id = r.id AND rt2.tag = ?
    )`
    params.push(opts.tag)
  }

  sql += ` GROUP BY r.id ORDER BY r.published_at DESC, r.name ASC`

  const { results } = await db.prepare(sql).bind(...params).all<TaggedRow>()

  return results.map(rowToRecommendation)
}

/** Fetch a single published recommendation by slug, with tags. */
export async function getRecommendation(
  db: D1Database,
  slug: string,
): Promise<Recommendation | null> {
  const row = await db
    .prepare(`${SELECT_WITH_TAGS('r.*')} AND r.slug = ? GROUP BY r.id`)
    .bind(slug)
    .first<TaggedRow>()

  return row ? rowToRecommendation(row) : null
}

/** Fetch all published recommendations for the AI chat context (includes tags). */
export async function listAllForChat(db: D1Database): Promise<Recommendation[]> {
  const columns = 'r.id, r.name, r.slug, r.category, r.excerpt, r.body_md, r.address, r.external_url'
  const { results } = await db
    .prepare(`${SELECT_WITH_TAGS(columns)} GROUP BY r.id ORDER BY r.category ASC, r.name ASC`)
    .all<TaggedRow>()
  return results.map(rowToRecommendation)
}

/** Slug and edit time of every published place, newest first (sitemap). */
export async function listPublishedSlugs(
  db: D1Database,
): Promise<Array<{ slug: string; updated_at: number }>> {
  const { results } = await db
    .prepare(`SELECT slug, updated_at FROM recommendations WHERE status = 'published' ORDER BY published_at DESC`)
    .all<{ slug: string; updated_at: number }>()
  return results
}

/** The fields an OG card shows, or null if the place is not published. */
export async function getPublishedCardData(
  db: D1Database,
  slug: string,
): Promise<Pick<Recommendation, 'name' | 'category' | 'excerpt' | 'address'> | null> {
  return db
    .prepare(`SELECT name, category, excerpt, address FROM recommendations WHERE slug = ? AND status = 'published'`)
    .bind(slug)
    .first<Pick<Recommendation, 'name' | 'category' | 'excerpt' | 'address'>>()
}

/** Edit time of a published place, or null if it is not published. */
export async function getPublishedUpdatedAt(db: D1Database, slug: string): Promise<number | null> {
  const row = await db
    .prepare(`SELECT updated_at FROM recommendations WHERE slug = ? AND status = 'published'`)
    .bind(slug)
    .first<{ updated_at: number }>()
  return row ? row.updated_at : null
}

/** Category counts for published recommendations. */
export async function categoryCounts(
  db: D1Database,
): Promise<Array<{ category: string; count: number }>> {
  const { results } = await db
    .prepare(`
      SELECT category, COUNT(*) AS count
      FROM recommendations
      WHERE status = 'published'
      GROUP BY category
      ORDER BY count DESC
    `)
    .all<{ category: string; count: number }>()
  return results
}
