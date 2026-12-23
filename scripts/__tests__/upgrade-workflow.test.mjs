import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const workflow = readFileSync('.github/workflows/upgrade.yml', 'utf8');
const script = workflow
  .match(/name: Choose the version to upgrade from\n[^]*? {8}run: \|\n((?: {10}.*\n)+)/)[1]
  .replace(/^ {10}/gm, '');
const HOUR = 3_600_000;

/** A main with one commit per given age in hours. A commit can carry a tag. */
function history(t, commits) {
  const dir = mkdtempSync(join(tmpdir(), 'lms-from-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (args, env = {}) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, ...env },
    }).trim();
  git(['init', '-q', '-b', 'main']);
  const shas = commits.map(({ age, tag }) => {
    const at = new Date(Date.now() - age * HOUR).toISOString();
    const dates = { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at };
    git(['commit', '-q', '--allow-empty', '--no-gpg-sign', '-m', `${age} hours old`], dates);
    if (tag) {
      git(['-c', 'tag.gpgSign=false', 'tag', tag]);
    }
    return git(['rev-parse', 'HEAD']);
  });
  return { dir, shas };
}

/** `passed` is what GitHub answers: the commits of green runs, newest first. Null: no answer. */
function chosen(dir, { base = '', passed = [] } = {}) {
  const output = join(dir, 'output');
  writeFileSync(output, '');
  const answer = passed === null ? 'exit 1' : `printf '%s\\n' ${passed.join(' ')}`;
  writeFileSync(join(dir, 'gh'), `#!/bin/bash\n${answer}\n`, { mode: 0o755 });
  // The shell GitHub uses for a step that names none.
  const { status } = spawnSync('bash', ['-e', '-c', script], {
    cwd: dir,
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      BASE: base,
      GITHUB_OUTPUT: output,
      GITHUB_REPOSITORY: 'example/lms',
    },
  });
  return { status, ref: readFileSync(output, 'utf8').match(/^ref=(.*)$/m)?.[1] };
}

test('a pull request upgrades from the commit it goes into', (t) => {
  const { dir } = history(t, [{ age: 30, tag: 'v0.1.0' }, { age: 1 }]);
  assert.deepEqual(chosen(dir, { base: 'abc123' }), { status: 0, ref: 'abc123' });
});

test('main upgrades from what it was a day ago while it never passed and has no release', (t) => {
  const { dir, shas } = history(t, [{ age: 60 }, { age: 30 }, { age: 5 }, { age: 1 }]);
  assert.deepEqual(chosen(dir), { status: 0, ref: shas[1] });
});

test('main upgrades from the last commit that passed, however old, so a break stays red', (t) => {
  const { dir, shas } = history(t, [{ age: 90 }, { age: 60 }, { age: 30 }, { age: 1 }]);
  assert.deepEqual(chosen(dir, { passed: [shas[1], shas[0]] }), { status: 0, ref: shas[1] });
});

test('main skips itself, newer commits and unknown ones among those that passed', (t) => {
  const { dir, shas } = history(t, [{ age: 90 }, { age: 60 }, { age: 1 }]);
  const passed = ['0'.repeat(40), shas[2], shas[0]];
  assert.deepEqual(chosen(dir, { passed }), { status: 0, ref: shas[0] });
  assert.deepEqual(chosen(dir, { passed: [shas[2]] }), { status: 0, ref: shas[1] });
});

test('fails when GitHub does not say what passed, and does not guess', (t) => {
  const { dir } = history(t, [{ age: 60 }, { age: 30 }, { age: 1 }]);
  assert.notEqual(chosen(dir, { passed: null }).status, 0);
});

test('main never upgrades from itself, also after a quiet day', (t) => {
  const { dir, shas } = history(t, [{ age: 60 }, { age: 30 }]);
  assert.deepEqual(chosen(dir), { status: 0, ref: shas[0] });
});

test('main upgrades from the last release before it', (t) => {
  const { dir, shas } = history(t, [
    { age: 90, tag: 'v0.1.0' },
    { age: 60, tag: 'v0.2.0-rc.1' },
    { age: 30, tag: 'video-test' },
    { age: 1, tag: 'v0.2.0' },
  ]);
  assert.deepEqual(chosen(dir, { passed: [shas[2]] }), { status: 0, ref: 'v0.2.0-rc.1' });
});

test('fails when there is nothing to upgrade from', (t) => {
  const { dir } = history(t, [{ age: 1 }]);
  const { status, ref } = chosen(dir);
  assert.notEqual(status, 0);
  assert.equal(ref, undefined);
});

test('the files that start the checks on a pull request exist', () => {
  const paths = [...workflow.matchAll(/^ {6}- '([^'*]+)'$/gm)].map(([, path]) => path);
  assert.ok(paths.length > 8);
  assert.deepEqual(
    paths.filter((path) => !existsSync(path)),
    [],
  );
});
