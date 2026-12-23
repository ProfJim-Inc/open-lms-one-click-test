// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The design system keeps React context, which a server component cannot hold. Vitest renders
// every module the same way, so only the bundler would otherwise notice a server module that
// draws from it; this reads the files the way the bundler sorts them.
const INVITE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BROWSER_ONLY = /^import\s+(?!type\s)[^;]*?from\s+['"](@open-lms\/maker-ui|@mui\/[^'"]+)['"]/m;
const IS_CLIENT = /^['"]use client['"]/;

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' ? [] : sources(path);
    }
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe('the invite page on the server', () => {
  const files = sources(INVITE);

  it('finds the page and its screen', () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
  });

  it('draws from the design system only in modules marked for the browser', () => {
    const wrong = files.filter((file) => {
      const source = readFileSync(file, 'utf8');
      return BROWSER_ONLY.test(source) && !IS_CLIENT.test(source);
    });
    expect(wrong).toEqual([]);
  });
});
