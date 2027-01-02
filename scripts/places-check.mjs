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
 *   --source-excerpt-file <p>  File holding the text quoted from the source (required)
 *   --source-excerpt <text>    Same, inline. Only for text you wrote yourself: the
 *                              calling shell expands $(...) and backticks in "...".
 *
 * Usage examples:
 *   node scripts/places-check.mjs list --local
 *   node scripts/places-check.mjs set-link cartel-coffee-lab https://cartelcoffeelab.com \
 *     --source-url https://cartelcoffeelab.com \
 *     --source-excerpt-file /tmp/excerpt.txt --local
 *   node scripts/places-check.mjs flag-closure some-place \
 *     --source-url https://www.yelp.com/biz/some-place \
 *     --source-excerpt-file /tmp/excerpt.txt
 */

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { esc, parseArgs, parseHoursJson, validateWriteArgs } from './places-check-lib.mjs';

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

/** Run a D1 query. Returns parsed JSON rows.
 * The SQL holds text quoted from web pages, so wrangler gets an argument
 * array and no shell. Never build a command string here. */
function d1(sql, { local } = {}) {
  const localFlag = local ? '--local' : '--remote';
  try {
    const out = execFileSync(
      WRANGLER,
      ['d1', 'execute', 'patrickslist-db', localFlag, '--command', sql, '--json'],
      { cwd: process.cwd(), encoding: 'utf8', env: process.env },
    );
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

/** Check a write command's args; returns them with the excerpt read from its file. */
function checkWriteArgs(cmd, args) {
  const errors = validateWriteArgs(cmd, args);
  if (errors.length) {
    for (const e of errors) console.error(`Error: ${e}`);
    process.exit(1);
  }
  if (!args.sourceExcerptFile) return args;
  const sourceExcerpt = readFileSync(args.sourceExcerptFile, 'utf8').trim();
  if (!sourceExcerpt) {
    console.error(`Error: excerpt file is empty: ${args.sourceExcerptFile}`);
    process.exit(1);
  }
  return { ...args, sourceExcerpt };
}

/** Write one field and its audit row. Returns the audit row's id.
 * These are two wrangler calls, because --command does not run several
 * statements reliably (lesson.wrangler-d1-command-no-multistatement~bdf2a026).
 * The audit row goes first: if the second call fails, the place is unchanged
 * and running the command again does the write. In the other order a retry sees
 * "No change" and the source is never recorded. */
function writeChange({ slug, field, old, value, sourceUrl, sourceExcerpt, local }) {
  const now = Date.now();
  const auditId = newId();
  d1(
    `INSERT INTO place_audit (id, place, field, old, new, source_url, source_excerpt, fetched_at, written_by, created_at)
     VALUES (${esc(auditId)}, ${esc(slug)}, ${esc(field)}, ${esc(old)}, ${esc(value)}, ${esc(sourceUrl)}, ${esc(sourceExcerpt)}, ${now}, 'places-check', ${now})`,
    { local }
  );
  try {
    d1(
      `UPDATE recommendations SET ${field} = ${esc(value)}, updated_at = ${now} WHERE slug = ${esc(slug)}`,
      { local }
    );
  } catch (err) {
    throw new Error(`Audit row ${auditId} was written but '${slug}' was not changed. Run the command again.\n${err.message}`);
  }
  return auditId;
}

function cmdSetLink({ slug, value, local, sourceUrl, sourceExcerpt }) {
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

  const auditId = writeChange({ slug, field: 'external_url', old, value, sourceUrl, sourceExcerpt, local });
  console.log(`set-link: '${slug}' external_url updated`);
  console.log(`  old: ${old}`);
  console.log(`  new: ${value}`);
  console.log(`  audit id: ${auditId}`);
}

function cmdSetHours({ slug, value, local, sourceUrl, sourceExcerpt }) {
  const normalized = parseHoursJson(value);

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

  const auditId = writeChange({ slug, field: 'hours_json', old, value: normalized, sourceUrl, sourceExcerpt, local });
  console.log(`set-hours: '${slug}' hours_json updated`);
  console.log(`  old: ${old}`);
  console.log(`  new: ${normalized}`);
  console.log(`  audit id: ${auditId}`);
}

function cmdFlagClosure({ slug, local, sourceUrl, sourceExcerpt }) {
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

const args = parseArgs(process.argv);

switch (args.cmd) {
  case 'list':
    cmdList(args);
    break;
  case 'set-link':
    cmdSetLink(checkWriteArgs(args.cmd, args));
    break;
  case 'set-hours':
    cmdSetHours(checkWriteArgs(args.cmd, args));
    break;
  case 'flag-closure':
    cmdFlagClosure(checkWriteArgs(args.cmd, args));
    break;
  default:
    console.error(`Unknown command: ${args.cmd ?? '(none)'}`);
    console.error('Usage: node scripts/places-check.mjs <list|set-link|set-hours|flag-closure> [args]');
    process.exit(1);
}
