#!/usr/bin/env node
/**
 * places-check.mjs — write script for patrickslist-validator
 *
 * Runs against patrickslist-db via wrangler d1 execute.
 * Pass --local to target the local dev database.
 *
 * Subcommands:
 *   list                       List published places with website, hours, last audit
 *   set-link <slug> <url>      Update external_url + write place_audit row
 *   set-hours <slug> <hours>   Update hours_json + write place_audit row
 *   flag-closure <slug>        Write a closure_flag audit row (no data change)
 *
 * Required for set-link / set-hours / flag-closure:
 *   --source-url <url>         Primary source page (required)
 *   --source-excerpt <text>    Quoted text from source (required)
 *
 * Usage examples:
 *   node scripts/places-check.mjs list --local
 *   node scripts/places-check.mjs set-link cartel-coffee-lab https://cartelcoffeelab.com \
 *     --source-url https://cartelcoffeelab.com \
 *     --source-excerpt "New site since 2025" --local
 *   node scripts/places-check.mjs flag-closure some-place \
 *     --source-url https://www.yelp.com/biz/some-place \
 *     --source-excerpt "Permanently closed per Yelp listing"
 */

import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

// Resolve wrangler from project root node_modules — avoids PATH issues in
// cron / non-interactive environments where wrangler is not on PATH.
const __dirname = dirname(fileURLToPath(import.meta.url));
const WRANGLER = resolve(__dirname, '..', 'node_modules', '.bin', 'wrangler');

// ── helpers ──────────────────────────────────────────────────────────────────

/**
 * Generate a ULID-like sortable ID using randomUUID.
 * Good enough for audit rows; not strictly ULID spec.
 */
function newId() {
  return randomUUID().replace(/-/g, '').toUpperCase().slice(0, 26);
}

/** Escape single quotes for SQLite string literals. */
function esc(s) {
  if (s == null) return 'NULL';
  return `'${String(s).replace(/'/g, "''")}'`;
}

/** Run a D1 query. Returns parsed JSON rows. */
function d1(sql, { local } = {}) {
  // Collapse to single line — wrangler --command chokes on literal \n escapes
  // produced by JSON.stringify when the SQL string contains real newlines.
  const singleLineSql = sql.replace(/\s+/g, ' ').trim();
  const localFlag = local ? '--local' : '--remote';
  const cmd = `${WRANGLER} d1 execute patrickslist-db ${localFlag} --command ${JSON.stringify(singleLineSql)} --json`;
  try {
    const out = execSync(cmd, { cwd: process.cwd(), encoding: 'utf8', env: process.env });
    const parsed = JSON.parse(out);
    // wrangler --json returns an array of result objects
    if (Array.isArray(parsed)) {
      const last = parsed[parsed.length - 1];
      return last?.results ?? [];
    }
    // wrangler may return a top-level error object { error: { text } }
    if (parsed?.error) {
      throw new Error(`wrangler error: ${parsed.error.text ?? JSON.stringify(parsed.error)}`);
    }
    return parsed?.results ?? [];
  } catch (err) {
    if (err.message?.startsWith('wrangler error:')) throw err;
    const stderr = err.stderr?.toString() ?? '';
    const stdout = err.stdout?.toString() ?? '';
    throw new Error(`D1 query failed:\n${stderr}${stdout}\n\nSQL:\n${sql}`);
  }
}

/** Parse CLI args into { cmd, slug, value, local, sourceUrl, sourceExcerpt }. */
function parseArgs(argv) {
  const args = argv.slice(2);
  const cmd = args[0];
  let slug = null;
  let value = null;
  let local = false;
  let sourceUrl = null;
  let sourceExcerpt = null;

  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a === '--local') { local = true; continue; }
    if (a === '--source-url') { sourceUrl = args[++i]; continue; }
    if (a === '--source-excerpt') { sourceExcerpt = args[++i]; continue; }
    if (!slug) { slug = a; continue; }
    if (!value) { value = a; continue; }
  }

  return { cmd, slug, value, local, sourceUrl, sourceExcerpt };
}

// ── subcommands ───────────────────────────────────────────────────────────────

function cmdList({ local }) {
  const rows = d1(
    `SELECT r.slug, r.name, r.external_url, r.hours_json,
            (SELECT a.created_at FROM place_audit a WHERE a.place = r.slug
             ORDER BY a.created_at DESC LIMIT 1) AS last_audit_at
     FROM recommendations r
     WHERE r.status = 'published'
     ORDER BY r.name ASC`,
    { local }
  );

  if (!rows.length) {
    console.log('No published places.');
    return;
  }

  console.log('slug                           name                           website                        hours                          last_audit');
  console.log('─'.repeat(130));
  for (const r of rows) {
    const lastAudit = r.last_audit_at
      ? new Date(r.last_audit_at).toISOString().slice(0, 10)
      : '—';
    const hours = r.hours_json
      ? Object.entries(JSON.parse(r.hours_json)).map(([d, h]) => `${d}:${h}`).join(' | ')
      : '—';
    console.log(
      String(r.slug).padEnd(31),
      String(r.name).padEnd(31),
      String(r.external_url ?? '—').padEnd(31),
      String(hours).slice(0, 31).padEnd(31),
      lastAudit
    );
  }
}

function requireSourceArgs({ sourceUrl, sourceExcerpt }) {
  if (!sourceUrl) {
    console.error('Error: --source-url is required');
    process.exit(1);
  }
  if (!sourceExcerpt) {
    console.error('Error: --source-excerpt is required');
    process.exit(1);
  }
}

function cmdSetLink({ slug, value, local, sourceUrl, sourceExcerpt }) {
  if (!slug) { console.error('Error: slug required'); process.exit(1); }
  if (!value) { console.error('Error: new URL required'); process.exit(1); }
  requireSourceArgs({ sourceUrl, sourceExcerpt });

  // Fetch current value
  const rows = d1(
    `SELECT slug, external_url FROM recommendations WHERE slug = ${esc(slug)} AND status = 'published'`,
    { local }
  );
  if (!rows.length) {
    console.error(`Error: no published place with slug '${slug}'`);
    process.exit(1);
  }
  const old = rows[0].external_url ?? null;

  if (old === value) {
    console.log(`No change — external_url for '${slug}' is already '${value}'`);
    return;
  }

  const now = Date.now();
  const auditId = newId();

  // Two separate calls — wrangler --command does not support multi-statement SQL
  // (lesson.wrangler-d1-command-no-multistatement~bdf2a026).
  d1(
    `UPDATE recommendations SET external_url = ${esc(value)}, updated_at = ${now} WHERE slug = ${esc(slug)}`,
    { local }
  );
  d1(
    `INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
     VALUES (${esc(auditId)}, ${esc(slug)}, 'external_url', ${esc(old)}, ${esc(value)}, ${esc(sourceUrl)}, ${esc(sourceExcerpt)}, ${now}, 'places-check', ${now})`,
    { local }
  );
  console.log(`set-link: '${slug}' external_url updated`);
  console.log(`  old: ${old}`);
  console.log(`  new: ${value}`);
  console.log(`  audit id: ${auditId}`);
}

function cmdSetHours({ slug, value, local, sourceUrl, sourceExcerpt }) {
  if (!slug) { console.error('Error: slug required'); process.exit(1); }
  if (!value) { console.error('Error: hours JSON required'); process.exit(1); }
  requireSourceArgs({ sourceUrl, sourceExcerpt });

  // Validate hours JSON
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    console.error(`Error: hours must be valid JSON (got: ${value})`);
    process.exit(1);
  }
  const normalized = JSON.stringify(parsed);

  const rows = d1(
    `SELECT slug, hours_json FROM recommendations WHERE slug = ${esc(slug)} AND status = 'published'`,
    { local }
  );
  if (!rows.length) {
    console.error(`Error: no published place with slug '${slug}'`);
    process.exit(1);
  }
  const old = rows[0].hours_json ?? null;

  if (old === normalized) {
    console.log(`No change — hours_json for '${slug}' is already up to date`);
    return;
  }

  const now = Date.now();
  const auditId = newId();

  // Two separate calls — wrangler --command does not support multi-statement SQL
  // (lesson.wrangler-d1-command-no-multistatement~bdf2a026).
  d1(
    `UPDATE recommendations SET hours_json = ${esc(normalized)}, updated_at = ${now} WHERE slug = ${esc(slug)}`,
    { local }
  );
  d1(
    `INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
     VALUES (${esc(auditId)}, ${esc(slug)}, 'hours_json', ${esc(old)}, ${esc(normalized)}, ${esc(sourceUrl)}, ${esc(sourceExcerpt)}, ${now}, 'places-check', ${now})`,
    { local }
  );
  console.log(`set-hours: '${slug}' hours_json updated`);
  console.log(`  old: ${old}`);
  console.log(`  new: ${normalized}`);
  console.log(`  audit id: ${auditId}`);
}

function cmdFlagClosure({ slug, local, sourceUrl, sourceExcerpt }) {
  if (!slug) { console.error('Error: slug required'); process.exit(1); }
  requireSourceArgs({ sourceUrl, sourceExcerpt });

  const rows = d1(
    `SELECT slug, name FROM recommendations WHERE slug = ${esc(slug)} AND status = 'published'`,
    { local }
  );
  if (!rows.length) {
    console.error(`Error: no published place with slug '${slug}'`);
    process.exit(1);
  }

  const now = Date.now();
  const auditId = newId();

  // closure_flag rows never change data — new and old are both NULL
  // Single INSERT; still using a separate call per convention
  // (lesson.wrangler-d1-command-no-multistatement~bdf2a026).
  d1(
    `INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
     VALUES (${esc(auditId)}, ${esc(slug)}, 'closure_flag', NULL, NULL, ${esc(sourceUrl)}, ${esc(sourceExcerpt)}, ${now}, 'places-check', ${now})`,
    { local }
  );
  console.log(`flag-closure: '${slug}' closure flag written (no data changed)`);
  console.log(`  source: ${sourceUrl}`);
  console.log(`  excerpt: ${sourceExcerpt}`);
  console.log(`  audit id: ${auditId}`);
}

// ── dispatch ──────────────────────────────────────────────────────────────────

const { cmd, slug, value, local, sourceUrl, sourceExcerpt } = parseArgs(process.argv);

switch (cmd) {
  case 'list':
    cmdList({ local });
    break;
  case 'set-link':
    cmdSetLink({ slug, value, local, sourceUrl, sourceExcerpt });
    break;
  case 'set-hours':
    cmdSetHours({ slug, value, local, sourceUrl, sourceExcerpt });
    break;
  case 'flag-closure':
    cmdFlagClosure({ slug, local, sourceUrl, sourceExcerpt });
    break;
  default:
    console.error(`Unknown command: ${cmd ?? '(none)'}`);
    console.error('Usage: node scripts/places-check.mjs <list|set-link|set-hours|flag-closure> [args]');
    process.exit(1);
}
