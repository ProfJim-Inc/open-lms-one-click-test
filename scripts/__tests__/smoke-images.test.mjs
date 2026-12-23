import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const smoke = readFileSync('.github/workflows/smoke.yml', 'utf8');
const compose = readFileSync('deploy/compose/docker-compose.yml', 'utf8');

// Only commands: a build in a comment builds nothing.
const buildCommands = smoke.match(/(?<=^ *(?:run: )?)docker build -f \S+ -t/gm);

/** scripts/smoke.sh starts Compose with `--build`, so it builds every image Compose builds. */
const builtBySmoke = (file) =>
  buildCommands.includes(`docker build -f deploy/docker/${file} -t`) ||
  compose.includes(`dockerfile: deploy/docker/${file}`);

test('the smoke workflow builds every Dockerfile, so a broken one fails the pull request', () => {
  assert.match(smoke, /^ *run: bash scripts\/smoke\.sh$/m);
  assert.match(readFileSync('scripts/smoke.sh', 'utf8'), /"\$\{compose\[@\]\}" up -d --build /);
  const files = readdirSync('deploy/docker').filter((name) => name.endsWith('Dockerfile'));
  assert.ok(files.length >= 4);
  assert.deepEqual(
    files.filter((file) => !builtBySmoke(file)),
    [],
  );
});
