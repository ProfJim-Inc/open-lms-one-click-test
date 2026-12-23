// Runs the real password reset script against a stand-in for Keycloak's admin CLI.
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';

const SCRIPT = resolve('deploy/keycloak/apply-password-reset.sh');
const FAKE = resolve('scripts/__tests__/fake-keycloak.mjs');
const slashes = (path) => path.replaceAll('\\', '/');

export const MAIL = {
  SMTP_HOST: 'mail.example.test',
  SMTP_PORT: '587',
  MAIL_FROM: 'Open LMS <no-reply@example.test>',
};

/** A realm as an install from before the reset has it. */
export const oldRealm = (realm = {}) => ({
  realm: { resetCredentialsFlow: 'reset credentials', attributes: { kept: 'yes' }, ...realm },
  flows: [{ id: 'built-in', alias: 'reset credentials', topLevel: true }],
  steps: [],
});

/** One start with these settings. `state` is what Keycloak holds before, and `after` once done. */
export function applyReset(t, state, settings = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'password-reset-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'realm.json'), JSON.stringify(state));
  writeFileSync(
    join(dir, 'kcadm.sh'),
    `#!/bin/bash\nexec "${slashes(process.execPath)}" "${slashes(FAKE)}" "${slashes(dir)}" "$@"\n`,
    { mode: 0o700 },
  );
  const { PATH, SYSTEMROOT } = process.env;
  const done = spawnSync('bash', ['-x', SCRIPT], {
    encoding: 'utf8',
    env: {
      SYSTEMROOT,
      PATH: `${dir}${process.platform === 'win32' ? ';' : ':'}${PATH}`,
      KEYCLOAK_URL: 'http://127.0.0.1:8080',
      KC_CLI_PASSWORD: 'admin-password',
      ...settings,
    },
  });
  const calls = existsSync(join(dir, 'calls'))
    ? readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n')
    : [];
  const shown = done.stdout + done.stderr + calls.join('\n');
  for (const secret of ['admin-password', settings.SMTP_PASSWORD].filter(Boolean)) {
    assert.ok(!shown.includes(secret), 'a secret was shown');
  }
  return {
    status: done.status,
    said: done.stdout.trim().split('\n').at(-1),
    errors: done.stderr.split('\n').filter((line) => line.startsWith('ERROR: ')),
    log: done.stderr,
    calls,
    verbs: calls.map((call) => call.split(' ')[0]),
    after: JSON.parse(readFileSync(join(dir, 'realm.json'), 'utf8')),
  };
}

let built;
/** The same realm once the steps are there, still without a mail server, as after `off`. */
export function builtRealm(t, realm = {}) {
  built ??= JSON.stringify(applyReset(t, oldRealm(), MAIL).after);
  const { flows, steps, last } = JSON.parse(built);
  return { flows, steps, last, realm: { ...oldRealm().realm, ...realm } };
}
