/**
 * places-check-helpers.ts
 *
 * Pure helper functions shared by scripts/places-check.mjs and its tests.
 * No side-effects; no D1 calls; no process.exit.
 */

/** Escape a value for SQLite string literals. Returns NULL (unquoted) for null/undefined. */
export function esc(s: string | null | undefined): string {
  if (s == null) return 'NULL';
  return `'${String(s).replace(/'/g, "''")}'`;
}

/** Validate hours JSON. Returns the normalized JSON string or throws. */
export function parseHoursJson(value: string): string {
  const parsed = JSON.parse(value); // throws on invalid JSON
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('hours must be a JSON object');
  }
  return JSON.stringify(parsed);
}

export interface ParsedArgs {
  cmd: string | undefined;
  slug: string | null;
  value: string | null;
  local: boolean;
  sourceUrl: string | null;
  sourceExcerpt: string | null;
}

/** Parse CLI argv array into structured args. */
export function parseArgs(argv: string[]): ParsedArgs {
  const args = argv.slice(2);
  const cmd = args[0];
  let slug: string | null = null;
  let value: string | null = null;
  let local = false;
  let sourceUrl: string | null = null;
  let sourceExcerpt: string | null = null;

  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a === '--local') { local = true; continue; }
    if (a === '--source-url') { sourceUrl = args[++i] ?? null; continue; }
    if (a === '--source-excerpt') { sourceExcerpt = args[++i] ?? null; continue; }
    if (!slug) { slug = a; continue; }
    if (!value) { value = a; continue; }
  }

  return { cmd, slug, value, local, sourceUrl, sourceExcerpt };
}

/** Returns a list of validation errors for a write command's args. Empty = valid. */
export type WriteCmd = 'set-link' | 'set-hours' | 'flag-closure';

export function validateWriteArgs(
  cmd: WriteCmd,
  args: ParsedArgs
): string[] {
  const errors: string[] = [];

  if (!args.slug) errors.push('slug is required');
  if (cmd === 'set-link' && !args.value) errors.push('new URL is required');
  if (cmd === 'set-hours' && !args.value) errors.push('hours JSON is required');
  if (!args.sourceUrl) errors.push('--source-url is required');
  if (!args.sourceExcerpt) errors.push('--source-excerpt is required');

  if (cmd === 'set-hours' && args.value) {
    try {
      parseHoursJson(args.value);
    } catch {
      errors.push('hours must be valid JSON');
    }
  }

  return errors;
}
