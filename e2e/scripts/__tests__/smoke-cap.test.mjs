import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countTestsByProject, findCapBreaches, SMOKE_CAP_PER_PROJECT } from '../smoke-cap.mjs';

const projectTests = (...projects) => projects.map((projectName) => ({ projectName }));

// Mirrors the shape of `playwright test --list --reporter=json`: files hold specs and describe blocks.
const REPORT = {
  suites: [
    {
      specs: [{ tests: projectTests('desktop', 'phone') }],
      suites: [{ specs: [{ tests: projectTests('desktop', 'phone') }], suites: [] }],
    },
    { specs: [{ tests: projectTests('desktop') }] },
  ],
};

test('the cap is 20 tests per project', () => assert.equal(SMOKE_CAP_PER_PROJECT, 20));

test('counts tests per project across files and nested describe blocks', () =>
  assert.deepEqual(countTestsByProject(REPORT), { desktop: 3, phone: 2 }));

test('an empty report counts nothing', () =>
  assert.deepEqual(countTestsByProject({ suites: [] }), {}));

test('under the cap passes', () =>
  assert.deepEqual(findCapBreaches({ desktop: 3, phone: 3 }, 20), []));

test('exactly at the cap passes', () => assert.deepEqual(findCapBreaches({ desktop: 20 }, 20), []));

test('over the cap fails with a message naming the project, count and cap', () =>
  assert.deepEqual(findCapBreaches({ desktop: 21, phone: 3 }, 20), [
    'desktop has 21 @smoke tests; the cap is 20. Move a journey to specs/journeys/<feature>/.',
  ]));
