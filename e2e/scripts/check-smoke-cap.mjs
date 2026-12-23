import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import process from 'node:process';
import { countTestsByProject, findCapBreaches, SMOKE_CAP_PER_PROJECT } from './smoke-cap.mjs';

const PLAYWRIGHT_CLI = createRequire(import.meta.url).resolve('@playwright/test/cli');
const LIST_SMOKE = ['test', '--list', '--grep', '@smoke', '--reporter=json'];

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function listSmokeTests() {
  const run = spawnSync(process.execPath, [PLAYWRIGHT_CLI, ...LIST_SMOKE], { encoding: 'utf8' });
  const report = JSON.parse(run.stdout);
  if (run.status !== 0 || report.errors.length > 0) {
    fail(
      `playwright could not list @smoke tests: ${report.errors.map((e) => e.message).join('; ')}`,
    );
  }
  return report;
}

const counts = countTestsByProject(listSmokeTests());
const breaches = findCapBreaches(counts, SMOKE_CAP_PER_PROJECT);
if (breaches.length > 0) {
  fail(breaches.join('\n'));
}
process.stdout.write(
  `@smoke tests per project: ${JSON.stringify(counts)}, cap ${SMOKE_CAP_PER_PROJECT}\n`,
);
