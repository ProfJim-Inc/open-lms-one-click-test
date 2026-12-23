import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import process from 'node:process';

const workflow = readFileSync('.github/workflows/deploy-branch-staging.yml', 'utf8').replaceAll(
  '\r',
  '',
);
const sha = 'a'.repeat(40);
const tag = 'staging-000000000042-000001-' + sha;
const image = (name) => 'ghcr.io/profjim-inc/open-lms-' + name + ':' + tag;

test('manual branch deploys only, with limited job permissions and no checkout credentials', () => {
  assert.match(workflow, /^on:\n {2}workflow_dispatch:\n(?=\S)/m);
  assert.match(workflow, /github.ref_type == 'branch'/);
  assert.match(workflow, /permissions: \{\}/);
  assert.match(workflow, /contents: read\n {6}packages: write/);
  assert.match(workflow, /persist-credentials: false/);
  assert.doesNotMatch(workflow, /kubeconfig|kubectl|:main\b|:latest\b/i);
});

function simulate(fail = '', run = '42', attempt = '1', diff = 0) {
  const script = workflow.match(/^ {8}run: \|\n((?: {10}.*\n|\n)+)/m)[1];
  const stub = `
    git() {
      [[ "$*" == "diff --quiet refs/remotes/origin/main HEAD -- packages/db/migrations/" ]] || return 128
      return "$DIFF"
    }
    docker() {
      if [[ $1 == login ]]; then read -r token; [[ "$token" == fixture ]]; return; fi
      echo "$*"
      [[ -z "$FAIL" || "$*" != *"$FAIL"* ]]
    }
  `;
  const result = spawnSync(
    process.platform === 'win32' ? process.env.ProgramFiles + '/Git/bin/bash.exe' : '/bin/bash',
    ['-c', stub + script],
    {
      encoding: 'utf8',
      env: {
        SystemRoot: process.env.SystemRoot,
        PATH: '/dev/null',
        GITHUB_TOKEN: 'fixture',
        GITHUB_ACTOR: 'ci',
        GITHUB_SHA: sha,
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_REPOSITORY: 'ProfJim-Inc/open-lms',
        GITHUB_RUN_NUMBER: run,
        GITHUB_RUN_ATTEMPT: attempt,
        FAIL: fail,
        DIFF: String(diff),
      },
    },
  );
  assert.ifError(result.error);
  const calls = result.stdout.split('\n').filter((line) => /^(build|push) /.test(line));
  return { status: result.status, calls, error: result.stderr, output: result.stdout };
}

test('the run identifies the branch, fetches main and explains the identity service limit', () => {
  assert.match(workflow, /^run-name: .*github\.ref_name/m);
  assert.match(workflow, /fetch-depth: 0/);
  assert.match(simulate().output, /Keycloak/);
});

for (const diff of [1, 128]) {
  test(`migration difference or failed comparison (${diff}) blocks even a retry before build`, () => {
    const result = simulate('', '42', '2', diff);
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.calls, []);
    assert.match(result.error, /packages\/db\/migrations/);
  });
}

test('both images build before the first push and the API publishes last', () => {
  const { status, calls, error } = simulate();
  assert.equal(status, 0, error);
  assert.equal(calls.length, 4);
  assert.ok(calls[0].includes(image('web')) && calls[0].includes('--build-arg APP=web'));
  assert.ok(calls[1].includes(image('api')) && calls[1].includes('api.Dockerfile'));
  assert.deepEqual(calls.slice(2), ['push ' + image('web'), 'push ' + image('api')]);
});

for (const failure of [
  'next.Dockerfile',
  'api.Dockerfile',
  'push ' + image('web'),
  'push ' + image('api'),
]) {
  test('fails closed on ' + failure, () => {
    const { status, calls } = simulate(failure);
    assert.notEqual(status, 0);
    assert.ok(calls.at(-1).includes(failure));
  });
}

test('a retry of an earlier run sorts below a new deployment', () => {
  const last = (run, attempt) => simulate('', run, attempt).calls.at(-1);
  assert.ok(last('9', '10') < last('10', '1'));
  assert.ok(last('10', '1') < last('10', '2'));
});
