import type { Recommendation } from './types'

/** Fetch all published recommendations, with their tags. */
export async function listRecommendations(
  db: D1Database,
  opts: { category?: string; tag?: string; q?: string } = {},
): Promise<Recommendation[]> {
  let sql = `
    SELECT r.*,
           GROUP_CONCAT(rt.tag) AS tags_csv
    FROM recommendations r
    LEFT JOIN recommendation_tags rt ON rt.recommendation_id = r.id
    WHERE r.status = 'published'
  `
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

  const { results } = await db.prepare(sql).bind(...params).all<
    Recommendation & { tags_csv: string | null }
  >()

  return results.map((row: Recommendation & { tags_csv: string | null }) => ({
    ...row,
    tags: row.tags_csv ? row.tags_csv.split(',') : [],
  }))
}

/** Fetch a single published recommendation by slug, with tags. */
export async function getRecommendation(
  db: D1Database,
  slug: string,
): Promise<Recommendation | null> {
  const row = await db
    .prepare(`
      SELECT r.*,
             GROUP_CONCAT(rt.tag) AS tags_csv
      FROM recommendations r
      LEFT JOIN recommendation_tags rt ON rt.recommendation_id = r.id
      WHERE r.slug = ? AND r.status = 'published'
      GROUP BY r.id
    `)
    .bind(slug)
    .first<Recommendation & { tags_csv: string | null }>()

  if (!row) return null

  return {
    ...row,
    tags: row.tags_csv ? row.tags_csv.split(',') : [],
  }
}

/** Fetch all published recommendations for the AI chat context (includes tags). */
export async function listAllForChat(db: D1Database): Promise<Recommendation[]> {
  const { results } = await db
    .prepare(`
      SELECT r.id, r.name, r.slug, r.category, r.excerpt, r.body_md, r.address, r.external_url,
             GROUP_CONCAT(rt.tag) AS tags_csv
      FROM recommendations r
      LEFT JOIN recommendation_tags rt ON rt.recommendation_id = r.id
      WHERE r.status = 'published'
      GROUP BY r.id
      ORDER BY r.category ASC, r.name ASC
    `)
    .all<Recommendation & { tags_csv: string | null }>()
  return results.map(row => ({
    ...row,
    tags: row.tags_csv ? row.tags_csv.split(',') : [],
  }))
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
