// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PERMISSIONS } from '@open-lms/contracts';
import { describe, expect, it } from 'vitest';
import { ADMIN_HOME, ADMIN_MENU, ADMIN_SECTIONS, entriesOf, entryByKey } from '../menu';

const ADMIN_DIR = fileURLToPath(new URL('../..', import.meta.url));
const SHELL_DIR = path.join(ADMIN_DIR, '(shell)');
const ENTRIES = entriesOf(ADMIN_MENU);
// Every file Next.js can serve an address from: pages, route handlers and parallel-route defaults.
const SERVED = /^(page|route|default)\.(tsx?|jsx?|mdx?)$/;
const GUARDED_PAGE = /^export default adminPage\('([^']+)'/m;
const GUARDED_NOT_FOUND = /^export default adminNotFoundPage\(\)/m;
// A section's own address, which only leads on to one of the section's pages.
const GUARDED_SECTION = /^export default adminSectionPage\('([^']+)'\);$/m;
const GUARDED_SECTION_TITLE = /^export const generateMetadata = adminSectionTitle\('([^']+)'\);$/m;
const GUARDED_DATA = /^export const GET = adminData\('([^']+)'/m;
// A page below an entry's own may add its own name and rule; the key still has to match.
const GUARDED_TITLE =
  /^export const generateMetadata = adminTitle\(('([^']+)'|null)(, \{ name: .+, mayOpen: \w+ \})?\);$/m;

function servedFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      return servedFiles(full);
    }
    return SERVED.test(name) ? [full] : [];
  });
}

const relative = (file: string): string => path.relative(ADMIN_DIR, file).replaceAll('\\', '/');
const pageOf = (entryPath: string): string =>
  path.join(SHELL_DIR, entryPath.slice(ADMIN_HOME.length), 'page.tsx');
/** The address a file under the shell is served at, e.g. `/admin/people`. */
const routeOf = (file: string): string => {
  const folder = path.relative(SHELL_DIR, path.dirname(file)).replaceAll('\\', '/');
  return folder === '' ? ADMIN_HOME : `${ADMIN_HOME}/${folder}`;
};
const SHELL_FILES = servedFiles(SHELL_DIR).map((file) => [relative(file), file] as const);
const isData = (file: string): boolean => path.basename(file).startsWith('route.');
const PAGE_FILES = SHELL_FILES.filter(([, file]) => !isData(file));
const DATA_FILES = SHELL_FILES.filter(([, file]) => isData(file));
const keyOf = (file: string): string | undefined =>
  (isData(file) ? GUARDED_DATA : GUARDED_PAGE).exec(readFileSync(file, 'utf8'))?.[1];
const SECTION_FILES = SHELL_FILES.filter(([, file]) => keyOf(file) !== undefined);
const sectionOf = (file: string): string | undefined =>
  GUARDED_SECTION.exec(readFileSync(file, 'utf8'))?.[1];
const SECTION_HOMES = PAGE_FILES.filter(([, file]) => sectionOf(file) !== undefined);
const ENTRY_PAGES = PAGE_FILES.filter(([, file]) => sectionOf(file) === undefined);

describe('the admin menu config', () => {
  it('gives every entry its own key', () => {
    const keys = ENTRIES.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gives every entry its own path', () => {
    const paths = ENTRIES.map((entry) => entry.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('keeps every path inside the admin area', () => {
    const outside = ENTRIES.filter(
      (entry) => entry.path !== ADMIN_HOME && !entry.path.startsWith(`${ADMIN_HOME}/`),
    );
    expect(outside).toEqual([]);
  });

  it('only names permissions the API has', () => {
    const unknown = ENTRIES.filter(
      (entry) => entry.permission !== null && !PERMISSIONS.includes(entry.permission),
    );
    expect(unknown).toEqual([]);
  });

  it('leaves only the overview open to anyone with admin access', () => {
    const open = ENTRIES.filter((entry) => entry.permission === null).map((entry) => entry.key);
    expect(open).toEqual(['overview']);
  });

  it('throws for a key no entry has', () => {
    expect(() => entryByKey('nope')).toThrow('No admin menu entry has the key "nope".');
  });
});

describe('every menu entry has a real page', () => {
  it.each(ENTRIES)('$path', (entry) => {
    expect(existsSync(pageOf(entry.path))).toBe(true);
  });

  it.each(ENTRIES)('$path declares itself with the key "$key"', (entry) => {
    const source = readFileSync(pageOf(entry.path), 'utf8');
    expect(GUARDED_PAGE.exec(source)?.[1]).toBe(entry.key);
  });
});

describe('everything served under the admin shell goes through the guard', () => {
  it('finds the pages', () => {
    expect(SHELL_FILES.length).toBeGreaterThanOrEqual(ENTRIES.length);
  });

  it.each(ENTRY_PAGES)('%s is exported through the guard', (_name, file) => {
    const source = readFileSync(file, 'utf8');
    expect(GUARDED_PAGE.test(source) || GUARDED_NOT_FOUND.test(source)).toBe(true);
  });

  it('has one page for each section, at the address its pages sit under', () => {
    const homes = SECTION_HOMES.map(([, file]) => [sectionOf(file), routeOf(file)]);
    expect(homes).toEqual(Object.values(ADMIN_SECTIONS).map(({ key, path }) => [key, path]));
  });

  it.each(SECTION_HOMES)('%s takes its title from the guard, for the same section', (_n, file) => {
    const source = readFileSync(file, 'utf8');
    expect(GUARDED_SECTION_TITLE.exec(source)?.[1]).toBe(sectionOf(file));
    expect(source).not.toMatch(/^export const metadata\b/m);
  });

  it.each(SECTION_FILES)('%s is checked against the entry for its own address', (_name, file) => {
    const entryPath = entryByKey(keyOf(file) ?? '').path;
    const route = routeOf(file);
    // A page below a section (say /admin/people/42) may use that section's entry, but nothing
    // below the admin home may borrow the home's entry, which asks for no permission.
    const below = entryPath !== ADMIN_HOME && route.startsWith(`${entryPath}/`);
    expect(route === entryPath || below).toBe(true);
  });

  it.each(DATA_FILES)('%s only reads, and through the guard', (_name, file) => {
    const source = readFileSync(file, 'utf8');
    expect(GUARDED_DATA.test(source)).toBe(true);
    expect(source).not.toMatch(/^export .*\b(POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/m);
  });

  it.each(ENTRY_PAGES)('%s takes its title from the guard, with the same key', (_name, file) => {
    const source = readFileSync(file, 'utf8');
    const titleKey = GUARDED_TITLE.exec(source)?.[2] ?? null;
    expect(GUARDED_TITLE.test(source)).toBe(true);
    expect(titleKey).toBe(GUARDED_PAGE.exec(source)?.[1] ?? null);
    expect(source).not.toMatch(/^export const metadata\b/m);
  });

  it('has nothing served outside the shell except setup, sign-up and the way back from sign-in', () => {
    const outside = servedFiles(ADMIN_DIR)
      .filter((file) => !file.startsWith(SHELL_DIR))
      .map(relative);
    expect(outside).toEqual(['setup/page.tsx', 'sign-up/page.tsx', 'two-step/page.tsx']);
  });

  it('asks who is signed in on the way back from sign-in, before it draws or sends anyone on', () => {
    const source = readFileSync(`${ADMIN_DIR}/two-step/page.tsx`, 'utf8');
    expect(source).toContain('decideShell(await loadMe())');
  });
});
