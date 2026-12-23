import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

function prepare(t, state, { migrate = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'kc-db-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    join(dir, 'psql'),
    `#!/bin/bash
echo "$*" >> "$LOG"
case "$*" in
  *to_regnamespace*|*pg_roles*) if [[ $STATE == existing ]]; then echo t; else echo f; fi ;;
  *'\\password'*) read -r first; read -r second; [[ $first == "$KC_DB_PASSWORD" && $first == "$second" ]] ;;
esac`,
    { mode: 0o700 },
  );
  const secret = 'private-test-value';
  const result = spawnSync(
    'bash',
    ['-x', 'deploy/compose/keycloak-db.sh', ...(migrate ? ['migrate'] : [])],
    {
      encoding: 'utf8',
      env: {
        PATH: dir + ':' + process.env.PATH,
        LOG: join(dir, 'sql'),
        STATE: state,
        KC_DB_PASSWORD: secret,
      },
    },
  );
  const sql = readFileSync(join(dir, 'sql'), 'utf8');
  assert.ok(!(sql + result.stdout + result.stderr).includes(secret));
  return { ...result, sql };
}

test('creates a login and schema on an existing Postgres volume', (t) => {
  const result = prepare(t, 'empty');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.sql, /CREATE ROLE keycloak LOGIN/);
  assert.match(result.sql, /CREATE SCHEMA IF NOT EXISTS keycloak AUTHORIZATION keycloak/);
});

test('a repeat start leaves the role and password alone', (t) => {
  const result = prepare(t, 'existing');
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.sql, /CREATE ROLE|password/);
});

test('only migration can prepare a role alongside H2 and it refuses an existing target', (t) => {
  const options = { migrate: true };
  assert.notEqual(prepare(t, 'existing', options).status, 0);
  const result = prepare(t, 'empty', options);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.sql, /CREATE SCHEMA/);
});
