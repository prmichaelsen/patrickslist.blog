/* @scry.entry
id: code.patrickslist-sqlite-d1-test-helper~007a39ed
kind: code
status: active
weight: 0.3
tags: ["topic:patrickslist", "patrickslist", "topic:testing", "testing"]
summary: >
  In-memory SQLite stand-in for D1 that runs the real migrations and real SQL in patrickslist tests.
  Also: sqliteD1, placesD1, node:sqlite, fake D1, draft and archived rows.
applies: writing a patrickslist test that reads or writes the database
seeded_questions:
  - "How do I test patrickslist SQL without Cloudflare?"
  - "sqliteD1 test helper"
@scry.entry.end */
/**
 * An in-memory SQLite database with the D1 calls this site uses, so tests run
 * the real SQL against the real migrations. Not imported by production code.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

type Value = string | number | null

export function sqliteD1(
  migrations = readdirSync('migrations').filter(f => f.endsWith('.sql')).sort(),
  seedSql = '',
): D1Database {
  const db = new DatabaseSync(':memory:')
  for (const file of migrations) db.exec(readFileSync(`migrations/${file}`, 'utf8'))
  db.exec(seedSql)
  return {
    prepare: (sql: string) => {
      let args: Value[] = []
      const stmt = {
        bind: (...a: Value[]) => { args = a; return stmt },
        first: async () => db.prepare(sql).get(...args) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...args) }),
        run: async () => db.prepare(sql).run(...args),
      }
      return stmt
    },
  } as unknown as D1Database
}

const DAY = Date.UTC(2026, 11, 25, 12)

/** One place per status, all tagged 'patio', and no seed data from migrations. */
export function placesD1(): D1Database {
  const row = (status: string) => `
    INSERT INTO recommendations (id, name, slug, category, body_md, excerpt, address, status, published_at, created_at, updated_at)
    VALUES ('${status}', '${status} bar', '${status}-bar', 'drink', 'notes', 'short', '1 Main St', '${status}', ${DAY}, ${DAY}, ${DAY});
    INSERT INTO recommendation_tags (recommendation_id, tag) VALUES ('${status}', 'patio');`
  return sqliteD1(undefined, `
    DELETE FROM recommendation_tags;
    DELETE FROM recommendations;
    ${['published', 'draft', 'archived'].map(row).join('\n')}`)
}
