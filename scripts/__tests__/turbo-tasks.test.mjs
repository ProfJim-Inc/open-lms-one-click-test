import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const turbo = readJson('turbo.json');

const builtToDist = readdirSync('packages')
  .map((name) => readJson(`packages/${name}/package.json`))
  .filter((manifest) => String(manifest.main ?? '').startsWith('dist/'))
  .map((manifest) => manifest.name);

test('some workspace packages are only usable once built to dist/', () => {
  assert.ok(builtToDist.includes('@open-lms/contracts'), builtToDist.join(', '));
});

// On a fresh clone dist/ is empty, so anything that runs app code must build those packages first.
for (const task of ['dev', 'typecheck', 'test']) {
  test(`${task} builds the packages it depends on first`, () => {
    assert.ok(turbo.tasks[task]?.dependsOn?.includes('^build'), JSON.stringify(turbo.tasks[task]));
  });
}
