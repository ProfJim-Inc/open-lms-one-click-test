import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', 'me');
const HANDLER = /^export const (GET|POST|DELETE) = learner(Route|Redirect|Picture)[<(]/m;
const OTHER_EXPORT = /^export (?!const (GET|POST|DELETE) = learner(Route|Redirect|Picture)[<(])/m;

function routeFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return routeFiles(path);
    }
    return entry.name === 'route.ts' ? [path] : [];
  });
}

describe('every address the browser can call for a learner', () => {
  const files = routeFiles(ROOT);

  it('is found by this test', () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  it.each(files)('%s answers only through the same-origin wrapper', (file) => {
    const source = readFileSync(file, 'utf8');
    expect(source).toMatch(HANDLER);
    expect(source).not.toMatch(OTHER_EXPORT);
  });
});
