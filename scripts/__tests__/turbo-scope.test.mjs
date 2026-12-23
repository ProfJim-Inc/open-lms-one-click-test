import assert from 'node:assert/strict';
import { test } from 'node:test';
import { turboScope } from '../turbo-scope.mjs';

const AFFECTED = '--affected';
const EVERYTHING = '';

const argsFor = (changedFiles) => turboScope(changedFiles).args;

test('without a PR base (a push to main) every package runs', () =>
  assert.equal(argsFor(null), EVERYTHING));

test('package-only changes run the affected packages', () =>
  assert.equal(argsFor(['apps/api/src/app.ts', 'packages/contracts/src/index.ts']), AFFECTED));

test('docs-only changes run the affected packages (none)', () =>
  assert.equal(argsFor(['README.md', 'docs/adr/0001.md']), AFFECTED));

const SHARED_ROOT_FILES = [
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'tsconfig.base.json',
  'eslint.config.mjs',
  '.nvmrc',
  '.github/workflows/ci.yml',
];

for (const file of SHARED_ROOT_FILES) {
  test(`a change to ${file} runs every package`, () =>
    assert.equal(argsFor(['apps/api/src/app.ts', file]), EVERYTHING));
}

// turbo already widens these to their dependents, or to every package for turbo.json.
const LEFT_TO_TURBO = [
  'apps/web/package.json',
  'apps/api/tsconfig.json',
  'packages/config/eslint/size.mjs',
  'turbo.json',
  '.github/workflows/e2e.yml',
];

for (const file of LEFT_TO_TURBO) {
  test(`a change to ${file} is left to --affected`, () => assert.equal(argsFor([file]), AFFECTED));
}

test('the reason names the shared file that forced a full run', () =>
  assert.match(turboScope(['pnpm-lock.yaml']).reason, /pnpm-lock\.yaml/));
