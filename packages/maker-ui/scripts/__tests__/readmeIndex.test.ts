// @vitest-environment node
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error -- plain ESM script without type declarations
import { buildTable, END, runReadmeIndex, START } from '../readmeIndex.mjs';

const GROUPS = ['actions'];
let root = '';

function doc(name: string, note: string): void {
  const dir = join(root, 'src', 'components', 'actions', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.md`), `<!-- index: ${note} -->\n\n# ${name}\n`);
}

function readme(between: string): string {
  return `# Package\n\nIntro stays.\n\n${START}\n\n${between}\n\n${END}\n\nFooter stays.\n`;
}

const options = (check: boolean) => ({
  root,
  readmePath: join(root, 'README.md'),
  componentsDir: join(root, 'src', 'components'),
  groups: GROUPS,
  check,
});

const readReadme = (): string => readFileSync(join(root, 'README.md'), 'utf8');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'readme-index-'));
  doc('Spinner', 'status spinner');
  doc('Button', 'four weights');
  mkdirSync(join(root, 'src', 'components', 'actions', 'shared'));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('readme index', () => {
  it('builds one sorted row per component folder, skipping shared/', () => {
    const table = buildTable({
      root,
      componentsDir: join(root, 'src', 'components'),
      groups: GROUPS,
    });
    expect(table.split('\n')).toEqual([
      '| Group | Component | Notes |',
      '| --- | --- | --- |',
      '| Actions | [Button](src/components/actions/Button/Button.md) | four weights |',
      '| Actions | [Spinner](src/components/actions/Spinner/Spinner.md) | status spinner |',
    ]);
  });

  it('write mode replaces only the text between the markers', async () => {
    writeFileSync(join(root, 'README.md'), readme('| stale | table |'));
    const result = await runReadmeIndex(options(false));
    const written = readReadme();
    expect(result.ok).toBe(true);
    expect(written).toContain('Intro stays.');
    expect(written).toContain('Footer stays.');
    expect(written).toContain('[Spinner](src/components/actions/Spinner/Spinner.md)');
    expect(written).not.toContain('stale');
  });

  it('--check passes when the README matches', async () => {
    writeFileSync(join(root, 'README.md'), readme(''));
    await runReadmeIndex(options(false));
    const result = await runReadmeIndex(options(true));
    expect(result).toEqual({ ok: true, message: 'README component index is up to date.' });
  });

  it('--check fails on a stale index and leaves the README untouched', async () => {
    writeFileSync(join(root, 'README.md'), readme(''));
    await runReadmeIndex(options(false));
    doc('IconButton', 'needs an aria-label');
    const before = readReadme();
    const result = await runReadmeIndex(options(true));
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/stale/);
    expect(readReadme()).toBe(before);
  });

  it('names the doc that has no index header', async () => {
    writeFileSync(join(root, 'src', 'components', 'actions', 'Button', 'Button.md'), '# Button\n');
    writeFileSync(join(root, 'README.md'), readme(''));
    await expect(runReadmeIndex(options(true))).rejects.toThrow(/Button\.md has no/);
  });

  it('refuses a README without both markers', async () => {
    writeFileSync(join(root, 'README.md'), '# Package\n');
    await expect(runReadmeIndex(options(false))).rejects.toThrow(/needs/);
  });
});
