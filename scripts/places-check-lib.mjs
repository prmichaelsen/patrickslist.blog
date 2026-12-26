/**
 * places-check-lib.mjs — pure helpers for scripts/places-check.mjs.
 * No side effects, no D1 calls, no process.exit.
 */

/** Escape a value for SQLite string literals. Returns NULL (unquoted) for null/undefined. */
export function esc(s) {
  if (s == null) return 'NULL';
  return `'${String(s).replace(/'/g, "''")}'`;
}

/** Validate hours JSON (an object). Returns the normalized JSON string or throws. */
export function parseHoursJson(value) {
  const parsed = JSON.parse(value); // throws on invalid JSON
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('hours must be a JSON object');
  }
  return JSON.stringify(parsed);
}

/** Parse CLI argv into structured args. */
export function parseArgs(argv) {
  const args = argv.slice(2);
  const out = {
    cmd: args[0],
    slug: null,
    value: null,
    local: false,
    sourceUrl: null,
    sourceExcerpt: null,
    sourceExcerptFile: null,
  };

  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a === '--local') { out.local = true; continue; }
    if (a === '--source-url') { out.sourceUrl = args[++i] ?? null; continue; }
    if (a === '--source-excerpt') { out.sourceExcerpt = args[++i] ?? null; continue; }
    if (a === '--source-excerpt-file') { out.sourceExcerptFile = args[++i] ?? null; continue; }
    if (!out.slug) { out.slug = a; continue; }
    if (!out.value) { out.value = a; continue; }
  }

  return out;
}

/** Returns a list of validation errors for a write command's args. Empty = valid. */
export function validateWriteArgs(cmd, args) {
  const errors = [];

  if (!args.slug) errors.push('slug is required');
  if (cmd === 'set-link' && !args.value) errors.push('new URL is required');
  if (cmd === 'set-hours' && !args.value) errors.push('hours JSON is required');
  if (!args.sourceUrl) errors.push('--source-url is required');
  if (args.sourceExcerpt && args.sourceExcerptFile) {
    errors.push('use --source-excerpt-file or --source-excerpt, not both');
  } else if (!args.sourceExcerpt && !args.sourceExcerptFile) {
    errors.push('--source-excerpt-file (or --source-excerpt) is required');
  }

  if (cmd === 'set-hours' && args.value) {
    try {
      parseHoursJson(args.value);
    } catch {
      errors.push(`hours must be a JSON object (got: ${args.value})`);
    }
  }

  return errors;
}
