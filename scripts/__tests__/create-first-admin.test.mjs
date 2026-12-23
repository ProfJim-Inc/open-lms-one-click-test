import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const FIRST = [];
const PERSON = ['person@example.org'];
const ADMIN = ['person@example.org', '--admin'];

/** Runs the account script against a Keycloak command that only writes down its first words. */
function create(t, args, code) {
  const dir = mkdtempSync(join(tmpdir(), 'lms-first-admin-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const log = join(dir, 'calls');
  writeFileSync(log, '');
  writeFileSync(
    join(dir, 'kcadm.sh'),
    '#!/bin/bash\necho "$*" >> "$LOG"\nif [[ $1 == create ]]; then echo new-id; fi\n',
    { mode: 0o755 },
  );
  const { status, stdout, stderr } = spawnSync(
    'bash',
    ['deploy/keycloak/create-first-admin.sh', ...args],
    {
      encoding: 'utf8',
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        LOG: log,
        KC_BOOTSTRAP_ADMIN_PASSWORD: 'fixture',
        BOOTSTRAP_ADMIN_EMAIL: 'admin@example.org',
        LMS_WEB_URL: 'https://lms.example.org',
        ...(code === undefined ? {} : { REQUIRE_ADMIN_MFA: code }),
      },
    },
  );
  assert.equal(status, 0, stderr);
  return {
    asksForCode: /--rolename lms-admin/.test(readFileSync(log, 'utf8')),
    tellsOfCode: /authenticator app/.test(stdout),
    address: stdout.match(/Address: +(\S+)/)[1],
  };
}

test('no account is asked for a code once the install turns that off', (t) => {
  for (const args of [FIRST, PERSON, ADMIN]) {
    const { asksForCode, tellsOfCode } = create(t, args, 'false');
    assert.deepEqual([asksForCode, tellsOfCode], [false, false], `${args}`);
  }
});

test('otherwise admins are asked for a code and other people are not', (t) => {
  // The API takes a missing, empty or mistyped value for on. An account without the role would then
  // be locked out of the admin pages.
  for (const code of [undefined, '', 'true', 'yes']) {
    for (const [args, expected] of [
      [FIRST, true],
      [ADMIN, true],
      [PERSON, false],
    ]) {
      const { asksForCode, tellsOfCode } = create(t, args, code);
      assert.deepEqual([asksForCode, tellsOfCode], [expected, expected], `${args} with ${code}`);
    }
  }
});

test('the first admin is sent to the admin area, anyone else to the start page', (t) => {
  assert.equal(create(t, FIRST).address, 'https://lms.example.org/admin');
  assert.equal(create(t, PERSON).address, 'https://lms.example.org/');
});
