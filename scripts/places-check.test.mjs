// @vitest-environment node
// Runs the real script against a fake wrangler that records its arguments.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPTS = dirname(fileURLToPath(import.meta.url));
const HOSTILE = "$(touch marker) `touch marker2` costs $5 at $HOME, it's \"new\"\n  two  spaces";

let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'places-check-'));
  mkdirSync(join(dir, 'scripts'));
  mkdirSync(join(dir, 'node_modules', '.bin'), { recursive: true });
  for (const f of ['places-check.mjs', 'places-check-lib.mjs']) {
    copyFileSync(join(SCRIPTS, f), join(dir, 'scripts', f));
  }
  const fake = join(dir, 'node_modules', '.bin', 'wrangler');
  writeFileSync(fake, `#!/usr/bin/env node
const fs = require('node:fs');
fs.appendFileSync('calls.jsonl', JSON.stringify(process.argv.slice(2)) + '\\n');
if (fs.existsSync('fail-on') && process.argv.join(' ').includes(fs.readFileSync('fail-on', 'utf8'))) process.exit(1);
console.log(JSON.stringify([{ results: [{ slug: 'p', external_url: null, hours_json: null }] }]));
`);
  chmodSync(fake, 0o755);
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(...args) {
  return spawnSync(process.execPath, [join(dir, 'scripts', 'places-check.mjs'), ...args], {
    cwd: dir,
    encoding: 'utf8',
  });
}

/** The SQL of every wrangler call so far. */
function sqlCalls() {
  if (!existsSync(join(dir, 'calls.jsonl'))) return [];
  return readFileSync(join(dir, 'calls.jsonl'), 'utf8').trim().split('\n')
    .map((line) => { const a = JSON.parse(line); return a[a.indexOf('--command') + 1]; });
}

const literal = (s) => `'${s.replace(/'/g, "''")}'`;

function expectNoMarkers() {
  expect(existsSync(join(dir, 'marker'))).toBe(false);
  expect(existsSync(join(dir, 'marker2'))).toBe(false);
}

const HOURS = '{"mon":"4pm-2am"}';
const SOURCE = ['--source-url', 'https://x.test/', '--source-excerpt', 'Mon 4pm-2am'];

describe('places-check.mjs writes', () => {
  it.each([
    ['set-hours', HOURS, 'hours_json', 'external_url'],
    ['set-link', 'https://x.test/new', 'external_url', 'hours_json'],
  ])('%s writes the audit row, then only its own field', (cmd, value, field, other) => {
    const r = run(cmd, 'p', value, ...SOURCE);
    expect(r.status, r.stderr).toBe(0);
    const [, insert, update, ...rest] = sqlCalls();
    expect(rest).toEqual([]);
    expect(insert).toMatch(/^INSERT INTO place_audit/);
    for (const part of [field, value, 'https://x.test/', 'Mon 4pm-2am']) expect(insert).toContain(literal(part));
    expect(update).toContain(`UPDATE recommendations SET ${field} = ${literal(value)}`);
    expect(update).toContain("WHERE slug = 'p'");
    expect(update).not.toContain(other);
  });

  it('leaves the place alone when the audit row cannot be written', () => {
    writeFileSync(join(dir, 'fail-on'), 'INSERT INTO place_audit');
    expect(run('set-hours', 'p', HOURS, ...SOURCE).status).toBe(1);
    expect(sqlCalls().some((sql) => sql.startsWith('UPDATE'))).toBe(false);
  });

  it('says to run again when the place could not be changed', () => {
    writeFileSync(join(dir, 'fail-on'), 'UPDATE recommendations');
    const r = run('set-hours', 'p', HOURS, ...SOURCE);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Run the command again');
  });
});

describe('places-check.mjs shell safety', () => {
  it('passes shell syntax in an excerpt file to wrangler unchanged', () => {
    writeFileSync(join(dir, 'excerpt.txt'), `${HOSTILE}\n`);
    const r = run('flag-closure', 'p', '--source-url', 'https://x.test/?a=$(touch marker)',
      '--source-excerpt-file', 'excerpt.txt', '--local');
    expect(r.status, r.stderr).toBe(0);
    const insert = sqlCalls().at(-1);
    expect(insert).toContain(literal(HOSTILE));
    expect(insert).toContain(literal('https://x.test/?a=$(touch marker)'));
    expectNoMarkers();
  });

  it('passes inline excerpts and new values unchanged', () => {
    const url = 'https://x.test/`touch marker2`';
    const r = run('set-link', 'p', url, '--source-url', url, '--source-excerpt', HOSTILE);
    expect(r.status, r.stderr).toBe(0);
    const [, insert, update] = sqlCalls();
    expect(update).toContain(literal(url));
    expect(insert).toContain(literal(HOSTILE));
    expectNoMarkers();
  });

  it.each(['null', '[1,2]', '42', 'nope'])('refuses hours %s before touching D1', (hours) => {
    const r = run('set-hours', 'p', hours, '--source-url', 'u', '--source-excerpt', 'e');
    expect(r.status).toBe(1);
    expect(sqlCalls()).toEqual([]);
  });

  it('refuses both excerpt forms at once, and an empty file', () => {
    writeFileSync(join(dir, 'empty.txt'), '\n');
    expect(run('flag-closure', 'p', '--source-url', 'u', '--source-excerpt', 'e',
      '--source-excerpt-file', 'empty.txt').status).toBe(1);
    expect(run('flag-closure', 'p', '--source-url', 'u',
      '--source-excerpt-file', 'empty.txt').status).toBe(1);
    expect(sqlCalls()).toEqual([]);
  });
});
