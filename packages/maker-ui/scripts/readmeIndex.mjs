// Builds the README component index from each component's `<!-- index: … -->` doc header.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as prettier from 'prettier';

export const START = '<!-- component-index:start -->';
export const END = '<!-- component-index:end -->';
export const GROUPS = [
  'actions',
  'inputs',
  'navigation',
  'selects',
  'pickers',
  'overlays',
  'data',
  'layout',
  'shell',
];
const HEADER = /^<!-- index: (.+?) -->/;

const title = (group) => group[0].toUpperCase() + group.slice(1);

function rowsFor(root, componentsDir, group) {
  const dir = join(componentsDir, group);
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== 'shared')
    .map((entry) => entry.name)
    .sort();
  return names.map((name) => {
    const doc = join(dir, name, `${name}.md`);
    const note = readFileSync(doc, 'utf8').match(HEADER)?.[1];
    if (!note) throw new Error(`${relative(root, doc)} has no "<!-- index: … -->" header`);
    const link = relative(root, doc).split('\\').join('/');
    return `| ${title(group)} | [${name}](${link}) | ${note} |`;
  });
}

/** The markdown table for every component under `componentsDir`, linked relative to `root`. */
export function buildTable({ root, componentsDir, groups = GROUPS }) {
  const rows = groups.flatMap((group) => rowsFor(root, componentsDir, group));
  return ['| Group | Component | Notes |', '| --- | --- | --- |', ...rows].join('\n');
}

/** Replaces only the text between the markers, then formats the README with prettier. */
export async function renderReadme(readme, table, readmePath) {
  const start = readme.indexOf(START);
  const end = readme.indexOf(END);
  if (start < 0 || end < start) throw new Error(`README.md needs ${START} and ${END} markers`);
  const next = `${readme.slice(0, start + START.length)}\n\n${table}\n\n${readme.slice(end)}`;
  const options = (await prettier.resolveConfig(readmePath)) ?? {};
  return prettier.format(next, { ...options, filepath: readmePath });
}

/** Writes the index, or with `check` only reports whether it is stale. Never exits the process. */
export async function runReadmeIndex({ root, readmePath, componentsDir, groups, check }) {
  const current = readFileSync(readmePath, 'utf8').replace(/\r\n/g, '\n');
  const table = buildTable({ root, componentsDir, groups });
  const next = await renderReadme(current, table, readmePath);
  if (check) {
    const ok = next === current;
    return {
      ok,
      message: ok
        ? 'README component index is up to date.'
        : 'README component index is stale. Run: pnpm --filter @open-lms/maker-ui docs:index',
    };
  }
  writeFileSync(readmePath, next);
  return { ok: true, message: 'README component index written.' };
}
