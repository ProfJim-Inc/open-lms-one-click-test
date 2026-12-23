// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Vitest swaps `server-only` for an empty module, so only a production build would otherwise
// notice a browser module that reaches one. This reads the imports the way the bundler follows them.
const HERE = dirname(fileURLToPath(import.meta.url));
const INVITE = resolve(HERE, '..');
const EXTENSIONS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];
// `import type …` and `import { type A, type B } …` are erased; anything else is followed.
const IMPORT = /^import\s+(?!type\s)(?:(\{[^}]*\})|[^'"]*?)\s*(?:from\s+)?['"]([^'"]+)['"]/gms;
const onlyTypes = (names: string | undefined): boolean =>
  names !== undefined &&
  names
    .slice(1, -1)
    .split(',')
    .filter((name) => name.trim() !== '')
    .every((name) => name.trim().startsWith('type '));

const fileOf = (from: string, to: string): string | null =>
  EXTENSIONS.map((ending) => resolve(dirname(from), `${to}${ending}`)).find(existsSync) ?? null;

/** The `server-only` modules a browser module pulls in, each with the chain that reaches it. */
function serverOnlyReached(start: string): string[] {
  const seen = new Set<string>();
  const found: string[] = [];
  const walk = (file: string, chain: string[]): void => {
    if (seen.has(file)) {
      return;
    }
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    // A server action is called from the browser, not bundled into it.
    if (/^['"]use server['"]/.test(source)) {
      return;
    }
    for (const [, names, target] of source.matchAll(IMPORT)) {
      if (target === 'server-only') {
        found.push([...chain, file].join(' -> '));
      } else if (target?.startsWith('.') && !onlyTypes(names)) {
        const next = fileOf(file, target);
        if (next !== null) {
          walk(next, [...chain, file]);
        }
      }
    }
  };
  walk(start, []);
  return found;
}

const clientModules = readdirSync(INVITE)
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => join(INVITE, name))
  .filter((file) => /^['"]use client['"]/.test(readFileSync(file, 'utf8')));

describe('the invite screens in the browser', () => {
  it('finds the browser modules to check', () => {
    expect(clientModules.length).toBeGreaterThan(5);
  });

  it.each(clientModules.map((file) => [basename(file), file]))(
    '%s pulls in nothing that is server-only',
    (_name, file) => {
      expect(serverOnlyReached(file)).toEqual([]);
    },
  );

  it('would notice one that does', () => {
    expect(serverOnlyReached(join(INVITE, 'setup.ts'))).not.toEqual([]);
  });
});
