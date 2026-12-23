import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('AD startup uses a matching certificate, isolates trust and cleans up on Compose failure', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ldap-ad-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(
    join(dir, 'docker'),
    `#!/bin/bash
set -eu
[[ $KEYCLOAK_DB == postgres ]] || exit 1
case " $* " in
  *" up "*)
    cd "$AD_TLS_DIR"
    openssl verify -purpose sslserver -verify_hostname dc.example.test -CAfile ca.pem server.pem
    if openssl verify -CAfile "$KEYCLOAK_CA" server.pem 2>/dev/null; then exit 1; fi
    [[ -n "$LDAP_BIND_CREDENTIAL" && -n "$LDAP_TEST_PASSWORD" && "$LDAP_BIND_CREDENTIAL" != "$LDAP_TEST_PASSWORD" ]]
    exit 17 ;;
  *" down -v --remove-orphans "*) touch "$TMPDIR/cleaned" ;;
  *" logs "*" dc "*) echo "dc log $LDAP_BIND_CREDENTIAL $LDAP_TEST_PASSWORD" ;;
  *) exit 2 ;;
esac
`,
    { mode: 0o700 },
  );
  const result = spawnSync('bash', ['scripts/__tests__/ldap-ad-test.sh'], {
    env: { ...process.env, TMPDIR: dir, PATH: dir + ':' + process.env.PATH },
    encoding: 'utf8',
  });
  assert.equal(result.status, 17, result.stderr);
  assert.match(result.stderr, /dc log \[redacted\] \[redacted\]/);
  assert.deepEqual(readdirSync(dir).sort(), ['cleaned', 'docker']);
});

test('only an explicit invalid_grant with no token counts as a rejected password', () => {
  const invalid = { error: 'invalid_grant', error_description: 'Invalid user credentials' };
  for (const [status, body, rejected] of [
    [400, invalid, true],
    [400, { error: 'invalid_grant', error_description: 'Account is not fully set up' }, false],
    [400, { error: 'invalid_client' }, false],
    [500, invalid, false],
    [200, { access_token: 'unexpected' }, false],
    [400, { ...invalid, access_token: 'unexpected' }, false],
  ]) {
    const result = spawnSync(
      'bash',
      [
        '-ec',
        `
      set -uo pipefail
      source scripts/__tests__/ldap-test-common.sh
      curl() { cat >/dev/null; printf '%s\\n%s' "$BODY" "$STATUS"; }
      KEYCLOAK_URL=http://localhost
      assert_denied alice "$(openssl rand -hex 16)"
    `,
      ],
      { env: { ...process.env, BODY: JSON.stringify(body), STATUS: String(status) } },
    );
    assert.equal(result.status === 0, rejected, JSON.stringify({ status, body }));
  }
});

test('Keycloak test requests keep bearer tokens out of curl arguments', () => {
  const result = spawnSync('bash', [
    '-ec',
    `
      source scripts/__tests__/ldap-test-common.sh
      KEYCLOAK_URL=http://localhost
      KEYCLOAK_ADMIN_TOKEN=$(openssl rand -hex 16)
      token() { printf %s "$KEYCLOAK_ADMIN_TOKEN"; }
      curl() {
        [[ "$*" != *"$KEYCLOAK_ADMIN_TOKEN"* && "$*" == *"-H @-"* ]] || return 1
        read -r header
        [[ $header == "Authorization: Bearer $KEYCLOAK_ADMIN_TOKEN" ]] || return 1
        echo '{"sub":"person","email":"alice@example.test","email_verified":true}'
      }
      admin users >/dev/null
      check_sign_in person
    `,
  ]);
  assert.equal(result.status, 0);
});
