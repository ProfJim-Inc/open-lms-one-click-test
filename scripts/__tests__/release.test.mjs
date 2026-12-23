import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const workflow = readFileSync('.github/workflows/release.yml', 'utf8');
const sha = '0123456789abcdef0123456789abcdef01234567';
const IMAGES = ['api', 'web', 'keycloak'].map((name) => 'ghcr.io/profjim-inc/open-lms-' + name);
const digestOf = (image) => 'sha256:' + String(IMAGES.indexOf(image) + 1).repeat(64);
const built = Object.fromEntries(IMAGES.map((image) => [`${image}:${sha}`, digestOf(image)]));

test('only a version tag starts a release', () => {
  assert.match(workflow, /^on:\n {2}push:\n {4}tags: \['v\*'\]\npermissions: \{\}$/m);
});

// Run the workflow's Bash with no executables on PATH, so nothing reaches GitHub or the registry.
function release(
  tag,
  {
    place = 'behind',
    passed = '1',
    upgraded = '1',
    registry = built,
    down = '',
    page = false,
  } = {},
) {
  const script = workflow.match(/^ {8}run: \|\n((?: {10}.*\n|\n)+)/m)[1].replace(/^ {10}/gm, '');
  const stub = `
    gh() {
      case "$1 $2" in
        "api repos/$GITHUB_REPOSITORY/compare/main...$GITHUB_SHA") echo "$PLACE" ;;
        "api repos/$GITHUB_REPOSITORY/actions/workflows/ci.yml/runs?head_sha=$GITHUB_SHA&branch=main&event=push&status=success")
          [[ -n $PASSED ]] && echo "$PASSED" ;;
        "api repos/$GITHUB_REPOSITORY/actions/workflows/upgrade.yml/runs?head_sha=$GITHUB_SHA&branch=main&status=success")
          [[ -n $UPGRADED ]] && echo "$UPGRADED" ;;
        "release view") [[ $PAGE == yes ]] ;;
        "release create") echo "gh $*" ;;
        *) return 1 ;;
      esac
    }
    docker() {
      if [[ $1 == login ]]; then read -r token; [[ $token == fixture ]]; return; fi
      if [[ "$1 $2 $3" == "buildx imagetools create" ]]; then echo "docker $*"; return; fi
      [[ "$1 $2 $3" == "buildx imagetools inspect" ]] || return 1
      if [[ $4 == "$DOWN" ]]; then echo "denied" >&2; return 1; fi
      local line
      while read -r line; do
        if [[ $line == "$4 "* ]]; then echo "\${line#* }"; return; fi
      done <<<"$REGISTRY"
      echo "ERROR: $4: not found" >&2
      return 1
    }
  `;
  const result = spawnSync('/bin/bash', ['-eo', 'pipefail', '-c', stub + script], {
    encoding: 'utf8',
    env: {
      PATH: '/dev/null',
      GITHUB_REF_NAME: tag,
      GITHUB_SHA: sha,
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_REPOSITORY: 'ProfJim-Inc/open-lms',
      GITHUB_ACTOR: 'ci',
      GH_TOKEN: 'fixture',
      PLACE: place,
      PASSED: passed,
      UPGRADED: upgraded,
      PAGE: page ? 'yes' : 'no',
      DOWN: down,
      REGISTRY: Object.entries(registry)
        .map((entry) => entry.join(' '))
        .join('\n'),
    },
  });
  return {
    ...result,
    numbered: result.stdout.split('\n').filter((line) => line.startsWith('docker ')),
    pages: result.stdout.split('\n').filter((line) => line.startsWith('gh release create')),
  };
}

function refuses(result, reason) {
  assert.notEqual(result.status, 0);
  assert.match(result.stdout + result.stderr, reason);
  assert.deepEqual([result.numbered, result.pages], [[], []]);
}

test('numbers the three images of the commit and writes the page', () => {
  const result = release('v0.2.0');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(
    result.numbered,
    IMAGES.map(
      (image) =>
        `docker buildx imagetools create --prefer-index=false --tag ${image}:v0.2.0 ${image}@${digestOf(image)}`,
    ),
  );
  assert.equal(result.pages.length, 1);
  assert.match(result.pages[0], /^gh release create v0\.2\.0 .*--verify-tag --title v0\.2\.0/);
  assert.match(result.stdout, /`scripts\/upgrade\.sh v0\.2\.0`/);
  for (const image of IMAGES) {
    assert.ok(result.stdout.includes(`| \`${image}:v0.2.0\` | \`${digestOf(image)}\` |`));
  }
  assert.match(result.stdout, /--generate-notes$/m);
});

test('a release candidate is marked as a pre-release', () => {
  assert.match(release('v0.2.0-rc.1').stdout, /--generate-notes --prerelease$/m);
});

for (const tag of ['v1', 'v1.2', 'v01.2.3', 'v1.2.3-', 'v1.2.3-test', 'v1.2.3.4', 'version-1']) {
  test(`refuses ${tag}`, () => refuses(release(tag), /is not a release number/));
}

test('refuses a commit that is not on main', () => {
  for (const place of ['ahead', 'diverged']) {
    refuses(release('v0.2.0', { place }), /is not on main/);
  }
});

test('refuses a commit whose tests have not passed on main', () => {
  refuses(release('v0.2.0', { passed: '0' }), /CI has not passed on main/);
});

test('refuses a commit whose upgrade has not been tested on main', () => {
  refuses(release('v0.2.0', { upgraded: '0' }), /'Compose upgrade' has not passed on main/);
});

test('changes nothing when GitHub does not say whether the tests passed', () => {
  for (const unknown of [{ passed: '' }, { upgraded: '' }]) {
    const { status, numbered, pages } = release('v0.2.0', unknown);
    assert.notEqual(status, 0);
    assert.deepEqual([numbered, pages], [[], []]);
  }
});

test('changes nothing while one image is missing', () => {
  const { [`${IMAGES[2]}:${sha}`]: _, ...registry } = built;
  refuses(release('v0.2.0', { registry }), /No keycloak image .*Publish images to GHCR/);
});

test('never gives a used number to other images', () => {
  const registry = { ...built, [`${IMAGES[1]}:v0.2.0`]: 'sha256:' + 'f'.repeat(64) };
  refuses(release('v0.2.0', { registry }), /already is another image/);
});

test('a registry error is not taken for a free number', () => {
  refuses(release('v0.2.0', { down: `${IMAGES[0]}:v0.2.0` }), /denied/);
});

test('running it again finishes a release that stopped halfway', () => {
  const registry = { ...built, [`${IMAGES[0]}:v0.2.0`]: digestOf(IMAGES[0]) };
  const result = release('v0.2.0', { registry, page: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.numbered.length, 3);
  assert.equal(result.pages.length, 0);
});
