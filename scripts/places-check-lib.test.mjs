import { describe, it, expect } from 'vitest';
import { esc, parseHoursJson, parseArgs, validateWriteArgs } from './places-check-lib.mjs';

describe('esc()', () => {
  it('wraps a plain string in single quotes', () => {
    expect(esc('hello')).toBe("'hello'");
  });

  it('escapes embedded single quotes', () => {
    expect(esc("it's")).toBe("'it''s'");
  });

  it('returns NULL for null', () => {
    expect(esc(null)).toBe('NULL');
  });

  it('returns NULL for undefined', () => {
    expect(esc(undefined)).toBe('NULL');
  });

  it('handles empty string', () => {
    expect(esc('')).toBe("''");
  });

  it('handles a URL with slashes', () => {
    expect(esc('https://example.com/path')).toBe("'https://example.com/path'");
  });
});

describe('parseHoursJson()', () => {
  it('accepts and normalizes a valid hours object', () => {
    const input = '{"mon":"9am-5pm","tue":"9am-5pm"}';
    const result = parseHoursJson(input);
    expect(JSON.parse(result)).toEqual({ mon: '9am-5pm', tue: '9am-5pm' });
  });

  it('throws on invalid JSON', () => {
    expect(() => parseHoursJson('not json')).toThrow();
  });

  it('throws on a JSON array', () => {
    expect(() => parseHoursJson('["mon"]')).toThrow('hours must be a JSON object');
  });

  it('throws on JSON null', () => {
    expect(() => parseHoursJson('null')).toThrow('hours must be a JSON object');
  });
});

describe('parseArgs()', () => {
  it('parses the list command with --local', () => {
    const result = parseArgs(['node', 'script.mjs', 'list', '--local']);
    expect(result.cmd).toBe('list');
    expect(result.local).toBe(true);
    expect(result.slug).toBeNull();
  });

  it('parses set-link with all args', () => {
    const result = parseArgs([
      'node', 'script.mjs', 'set-link', 'cartel-coffee-lab',
      'https://cartelcoffeelab.com',
      '--source-url', 'https://cartelcoffeelab.com',
      '--source-excerpt', 'New website as of 2025',
    ]);
    expect(result.cmd).toBe('set-link');
    expect(result.slug).toBe('cartel-coffee-lab');
    expect(result.value).toBe('https://cartelcoffeelab.com');
    expect(result.sourceUrl).toBe('https://cartelcoffeelab.com');
    expect(result.sourceExcerpt).toBe('New website as of 2025');
    expect(result.local).toBe(false);
  });

  it('parses flag-closure with --local', () => {
    const result = parseArgs([
      'node', 'script.mjs', 'flag-closure', 'some-place',
      '--source-url', 'https://yelp.com/biz/some-place',
      '--source-excerpt', 'Permanently closed',
      '--local',
    ]);
    expect(result.cmd).toBe('flag-closure');
    expect(result.slug).toBe('some-place');
    expect(result.local).toBe(true);
  });

  it('handles missing optional args gracefully', () => {
    const result = parseArgs(['node', 'script.mjs', 'list']);
    expect(result.sourceUrl).toBeNull();
    expect(result.sourceExcerpt).toBeNull();
  });
});

describe('validateWriteArgs()', () => {
  const base = {
    cmd: 'set-link',
    slug: 'cartel',
    value: 'https://new.com',
    local: false,
    sourceUrl: 'https://new.com',
    sourceExcerpt: 'New URL',
  };

  it('passes a fully valid set-link', () => {
    expect(validateWriteArgs('set-link', base)).toHaveLength(0);
  });

  it('errors when slug is missing', () => {
    const errors = validateWriteArgs('set-link', { ...base, slug: null });
    expect(errors).toContain('slug is required');
  });

  it('errors when value is missing for set-link', () => {
    const errors = validateWriteArgs('set-link', { ...base, value: null });
    expect(errors).toContain('new URL is required');
  });

  it('errors when value is missing for set-hours', () => {
    const errors = validateWriteArgs('set-hours', { ...base, value: null });
    expect(errors).toContain('hours JSON is required');
  });

  it('does not require value for flag-closure', () => {
    const errors = validateWriteArgs('flag-closure', { ...base, value: null });
    expect(errors).not.toContain('new URL is required');
    expect(errors).not.toContain('hours JSON is required');
  });

  it('errors when --source-url is missing', () => {
    const errors = validateWriteArgs('set-link', { ...base, sourceUrl: null });
    expect(errors).toContain('--source-url is required');
  });

  it('errors when --source-excerpt is missing', () => {
    const errors = validateWriteArgs('set-link', { ...base, sourceExcerpt: null });
    expect(errors).toContain('--source-excerpt-file (or --source-excerpt) is required');
  });

  it('errors when set-hours value is invalid JSON', () => {
    const errors = validateWriteArgs('set-hours', { ...base, value: 'not json' });
    expect(errors).toContain('hours must be a JSON object (got: not json)');
  });

  it('passes valid hours JSON for set-hours', () => {
    const errors = validateWriteArgs('set-hours', {
      ...base,
      value: '{"mon":"9am-5pm"}',
    });
    expect(errors).toHaveLength(0);
  });
});
