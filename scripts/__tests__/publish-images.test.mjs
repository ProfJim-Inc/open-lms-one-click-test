import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const workflow = readFileSync('.github/workflows/publish-images.yml', 'utf8');
const sha = '0123456789abcdef0123456789abcdef01234567';
const images = ['api', 'web', 'keycloak', 'files'].map(
  (name) => 'ghcr.io/profjim-inc/open-lms-' + name,
);
const shaPushes = images.map((image) => `push ${image}:${sha}`);
const mainPushes = images.map((image) => `push ${image}:main`);

test('only main pushes and manual runs can publish packages', () => {
  assert.match(workflow, /^on:\n  push:\n    branches: \[main\]\n  workflow_dispatch:\n(?=\S)/m);
  assert.match(workflow, /^permissions: \{\}$/m);
  assert.match(workflow, /^      cancel-in-progress: false$/m);
  assert.match(workflow, /^    permissions:\n      contents: read\n      packages: write$/m);
  assert.match(
    workflow,
    /actions\/checkout@[a-f0-9]{40} .*\n +with: \{ persist-credentials: false \}/,
  );
});

// Run the workflow's Bash with no executables on PATH so registry and API calls stay local.
function publish(ref, { tip = sha, existing = '', pullError = 'manifest unknown' } = {}) {
  const script = workflow.match(/^        run: \|\n((?:          .*\n|\n)+)/m)[1];
  const stub = `
    gh() {
      [[ "$*" == "api repos/$GITHUB_REPOSITORY/git/ref/heads/main --jq .object.sha" ]] || return 1
      echo "$TIP"
    }
    docker() {
      if [[ $1 == login ]]; then
        read -r token
        [[ "$*" == "login ghcr.io --username ci --password-stdin" && "$token" == fixture ]]
        return
      fi
      if [[ $1 == pull ]]; then
        [[ "$*" == "pull --platform linux/amd64 $EXISTING:$GITHUB_SHA" ]] && return 0
        echo "$PULL_ERROR" >&2
        return 1
      fi
      echo "$*"
    }
  `;
  const result = spawnSync('/bin/bash', ['-eo', 'pipefail', '-c', stub + script], {
    encoding: 'utf8',
    env: {
      PATH: '/dev/null',
      GITHUB_REF: ref,
      GITHUB_SHA: sha,
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'ProfJim-Inc/open-lms',
      GITHUB_ACTOR: 'ci',
      GITHUB_TOKEN: 'fixture',
      TIP: tip,
      EXISTING: existing,
      PULL_ERROR: pullError,
    },
  });
  const calls = result.stdout.split('\n');
  return {
    ...result,
    builds: calls.filter((s) => s.startsWith('build ')),
    pushes: calls.filter((s) => s.startsWith('push ')),
  };
}

test('a branch dispatch builds the four amd64 images and pushes only the full SHA', () => {
  const result = publish('refs/heads/test');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.pushes, shaPushes);
  assert.equal(result.builds.length, 4);
  for (const [i, file] of ['api', 'next', 'keycloak', 'seaweedfs'].entries()) {
    const build = result.builds[i];
    assert.ok(build.includes(`-f deploy/docker/${file}.Dockerfile `));
    assert.ok(build.includes(`-t ${images[i]}:${sha} `));
    assert.deepEqual(
      build.match(/--build-arg \S+/g) ?? [],
      file === 'next' ? ['--build-arg APP=web'] : [],
    );
    assert.match(build, /--platform linux\/amd64 /);
    const source = 'https://github.com/ProfJim-Inc/open-lms';
    assert.ok(build.includes(`--label org.opencontainers.image.source=${source} `));
    assert.ok(build.includes(`--label org.opencontainers.image.revision=${sha} `));
    assert.ok(build.endsWith(' .'));
  }
});

test('only the main branch promotes the same SHA images to main', () => {
  const result = publish('refs/heads/main');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.pushes, [...shaPushes, ...mainPushes]);
  for (const image of images)
    assert.ok(result.stdout.includes(`tag ${image}:${sha} ${image}:main`));
  assert.deepEqual(publish('refs/tags/main').pushes, shaPushes);
});

test('a retry after publishing only the API leaves its SHA intact and completes the set', () => {
  const rerun = publish('refs/heads/main', { existing: images[0] });
  assert.equal(rerun.status, 0, rerun.stderr);
  assert.equal(rerun.builds.length, 3);
  assert.deepEqual(rerun.pushes, [...shaPushes.slice(1), ...mainPushes]);
});

test('rerunning an older commit cannot roll back main', () => {
  const stale = publish('refs/heads/main', { tip: 'f'.repeat(40) });
  assert.equal(stale.status, 0, stale.stderr);
  assert.deepEqual(stale.pushes, shaPushes);
});

test('a registry error never authorises an overwrite', () => {
  const denied = publish('refs/heads/main', { pullError: 'denied' });
  assert.notEqual(denied.status, 0);
  assert.deepEqual(denied.pushes, []);
});

test('every commit gets its images, even when several merges land together', () => {
  const groups = [...workflow.matchAll(/^ *group: (.+)$/gm)].map((match) => match[1]);
  assert.deepEqual(groups, ['publish-images-sha-${{ github.sha }}']);
});
