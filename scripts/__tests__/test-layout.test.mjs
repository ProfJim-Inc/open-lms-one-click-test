import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

test('unit and integration suites live in __tests__ and browser specs in e2e', () => {
  const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      encoding: 'utf8',
    },
  ).split('\0');
  const suites = files.filter((path) =>
    /\.(test|spec)\.[cm]?[jt]sx?$|\/test_[^/]+\.py$|-test\.(py|sh)$/.test(path),
  );
  assert.ok(suites.length > 0);
  const loose = suites.filter(
    (path) =>
      !path.includes('/__tests__/') && !/(^|\/)e2e\/.*\.spec\.tsx?$/.test(path) && existsSync(path),
  );
  assert.deepEqual(loose, [], 'Move these tests under the nearest __tests__ folder');
});
