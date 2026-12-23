import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyLdap } from '../apply-ldap.mjs';

test('the LDAP template imports read-only users and keeps directory settings out of git', () => {
  const { provider, mappers } = JSON.parse(readFileSync('deploy/keycloak/ldap.json', 'utf8'));
  assert.equal(provider.providerType, 'org.keycloak.storage.UserStorageProvider');
  assert.equal(provider.providerId, 'ldap');
  const { config } = provider;
  assert.deepEqual(config.editMode, ['READ_ONLY']);
  assert.deepEqual(config.syncRegistrations, ['false']);
  assert.deepEqual(config.importEnabled, ['true']);
  assert.deepEqual(config.trustEmail, ['false']);
  assert.deepEqual(config.authType, ['simple']);
  assert.deepEqual(config.connectionUrl, ['${LDAP_CONNECTION_URL}']);
  assert.deepEqual(config.bindDn, ['${LDAP_BIND_DN}']);
  assert.deepEqual(config.bindCredential, ['${LDAP_BIND_CREDENTIAL}']);
  assert.deepEqual(config.usersDn, ['${LDAP_USERS_DN}']);
  assert.deepEqual(config.fullSyncPeriod, ['86400']);
  assert.deepEqual(config.changedSyncPeriod, ['3600']);
  const attributes = mappers.filter((m) => m.providerId === 'user-attribute-ldap-mapper');
  assert.equal(attributes.length, 3);
  for (const [key, value] of Object.entries({
    email: 'mail',
    firstName: 'givenName',
    lastName: 'sn',
  })) {
    const mapper = attributes.find((m) => m.config['user.model.attribute'][0] === key);
    assert.deepEqual(mapper.config['ldap.attribute'], [value]);
    assert.deepEqual(mapper.config['read.only'], ['true']);
  }
  const groups = mappers.find((m) => m.providerId === 'group-ldap-mapper').config;
  assert.deepEqual(groups['groups.dn'], ['${LDAP_GROUPS_DN}']);
  assert.deepEqual(groups.mode, ['READ_ONLY']);
  assert.deepEqual(groups['group.object.classes'], ['groupOfNames']);
  assert.deepEqual(groups['membership.ldap.attribute'], ['member']);
  assert.deepEqual(groups['membership.attribute.type'], ['DN']);
});

test('the LDIF has two complete people, one group referencing a fixture DN and no passwords', () => {
  const ldif = readFileSync('deploy/compose/ldap-test.ldif', 'utf8').replaceAll('\r\n', '\n');
  assert.doesNotMatch(ldif, /password|credential|secret/i);
  const entries = ldif.trim().split('\n\n');
  const users = entries.filter((e) => /^objectClass: inetOrgPerson$/im.test(e));
  assert.equal(users.length, 2);
  for (const ou of ['people', 'groups']) {
    assert.ok(
      entries.some((e) =>
        e.startsWith(`dn: ou=${ou},dc=example,dc=test\nobjectClass: organizationalUnit\nou: ${ou}`),
      ),
    );
  }
  for (const uid of ['alice', 'bob']) {
    const user = users.find((e) => e.startsWith(`dn: uid=${uid},ou=people,dc=example,dc=test\n`));
    assert.ok(user?.includes(`\nuid: ${uid}\n`));
    assert.ok(user.includes(`mail: ${uid}@example.test`));
    for (const key of ['cn', 'sn', 'givenName']) assert.match(user, new RegExp(`^${key}: .+`, 'm'));
  }
  const groups = entries.filter((e) => /^objectClass: groupOfNames$/im.test(e));
  assert.equal(groups.length, 1);
  assert.match(groups[0], /^dn: cn=learners,ou=groups,dc=example,dc=test$/m);
  assert.deepEqual(groups[0].match(/^member: .+$/gm), [
    'member: uid=alice,ou=people,dc=example,dc=test',
  ]);
});

const settings = {
  KEYCLOAK_URL: 'https://auth.example.test',
  KEYCLOAK_ADMIN_TOKEN: 'test-token',
  LDAP_CONNECTION_URL: 'ldaps://directory.example.test',
  LDAP_BIND_DN: 'cn=reader,dc=example,dc=test',
  LDAP_BIND_CREDENTIAL: 'test-"\\$&',
  LDAP_USERS_DN: 'ou=people,dc=example,dc=test',
  LDAP_GROUPS_DN: 'ou=groups,dc=example,dc=test',
};

for (const vendor of ['openldap', 'ad']) {
  test(`applies ${vendor} to lms, replaces the default name mapping and syncs groups before users`, async () => {
    const ad = vendor === 'ad';
    const calls = [];
    const request = async (url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer test-token');
      const root = 'https://auth.example.test/admin/realms/lms/';
      assert.ok(url.startsWith(root));
      const endpoint = url.slice(root.length);
      const body = options.body && JSON.parse(options.body);
      if (options.method === 'GET') {
        if (endpoint.startsWith('components?type=')) return Response.json([]);
        assert.equal(endpoint, 'components?parent=directory');
        return Response.json([
          { id: 'mail', name: 'email', providerId: 'user-attribute-ldap-mapper' },
          { id: 'sn', name: 'last name', providerId: 'user-attribute-ldap-mapper' },
          ad
            ? { id: 'cn', name: 'full name', providerId: 'full-name-ldap-mapper' }
            : { id: 'cn', name: 'first name', providerId: 'user-attribute-ldap-mapper' },
          ...(ad
            ? [
                {
                  id: 'controls',
                  name: 'MSAD account controls',
                  providerId: 'msad-user-account-control-mapper',
                },
              ]
            : []),
          { id: 'uid', name: 'username', providerId: 'user-attribute-ldap-mapper' },
        ]);
      }
      calls.push({ action: `${options.method} ${endpoint}`, body });
      if (endpoint === 'components') {
        const id = body.providerId === 'ldap' ? 'directory' : 'membership';
        return new Response(null, {
          status: 201,
          headers: { Location: root + 'components/' + id },
        });
      }
      if (endpoint.includes('/sync?')) return Response.json({ added: 2, updated: 0, failed: 0 });
      return new Response(null, { status: 204 });
    };
    const env = ad ? { ...settings, LDAP_VENDOR: vendor, LDAP_TRUST_EMAIL: 'true' } : settings;
    const result = await applyLdap(env, request);
    const { config } = calls[0].body;
    assert.deepEqual(config.bindCredential, [settings.LDAP_BIND_CREDENTIAL]);
    assert.deepEqual(config.bindDn, [settings.LDAP_BIND_DN]);
    assert.deepEqual(config.connectionUrl, [settings.LDAP_CONNECTION_URL]);
    assert.deepEqual(config.usersDn, [settings.LDAP_USERS_DN]);
    assert.deepEqual(config.searchScope, ['2']);
    assert.deepEqual(config.pagination, ['true']);
    assert.deepEqual(config.trustEmail, [ad ? 'true' : 'false']);
    assert.deepEqual(config.vendor, [ad ? 'ad' : 'other']);
    assert.deepEqual(config.usernameLDAPAttribute, [ad ? 'sAMAccountName' : 'uid']);
    assert.deepEqual(config.rdnLDAPAttribute, [ad ? 'cn' : 'uid']);
    assert.deepEqual(config.uuidLDAPAttribute, [ad ? 'objectGUID' : 'entryUUID']);
    assert.deepEqual(config.userObjectClasses, [
      ad ? 'person,organizationalPerson,user' : 'inetOrgPerson',
    ]);
    if (ad) assert.deepEqual(config.customUserSearchFilter, ['(objectCategory=person)']);
    const mappers = calls.filter((c) => c.body?.parentId === 'directory');
    assert.equal(mappers.length, 4);
    const group = mappers.find((c) => c.body.providerId === 'group-ldap-mapper').body;
    assert.deepEqual(group.config['group.object.classes'], [ad ? 'group' : 'groupOfNames']);
    assert.deepEqual(group.config['groups.dn'], [settings.LDAP_GROUPS_DN]);
    assert.deepEqual(
      calls.map((c) => c.action),
      [
        'POST components',
        'PUT components/mail',
        // AD's generated "full name" mapper is another kind, so it is replaced, not edited.
        ...(ad ? ['DELETE components/cn', 'POST components'] : ['PUT components/cn']),
        'PUT components/sn',
        'POST components',
        'POST user-storage/directory/mappers/membership/sync?direction=fedToKeycloak',
        'POST user-storage/directory/sync?action=triggerFullSync',
      ],
    );
    const firstName = mappers.find((c) => c.body.name === 'first name').body;
    assert.equal(firstName.providerId, 'user-attribute-ldap-mapper');
    assert.deepEqual(firstName.config['ldap.attribute'], ['givenName']);
    assert.equal(result.providerId, 'directory');
    assert.equal(result.users.added, 2);
  });
}

test('missing settings or an unknown vendor stop before any request', async () => {
  for (const key of [...Object.keys(settings), 'LDAP_VENDOR']) {
    await assert.rejects(applyLdap({ ...settings, [key]: '' }, assert.fail), new RegExp(key));
  }
});

test('refuses a duplicate provider and never prints a server response containing the bind password', async () => {
  await assert.rejects(
    applyLdap(settings, async () => Response.json([{ name: 'lms-ldap' }])),
    /already exists/,
  );
  await assert.rejects(
    applyLdap(settings, async () => new Response(settings.LDAP_BIND_CREDENTIAL, { status: 403 })),
    (err) => err.message.includes('403') && !err.message.includes(settings.LDAP_BIND_CREDENTIAL),
  );
});

test('a failed or skipped sync is an error even when Keycloak answers HTTP 200', async () => {
  for (const failure of [
    { failed: 1, added: 0, updated: 0 },
    { failed: 0, ignored: true, added: 0, updated: 0 },
    { failed: 0 },
  ]) {
    await assert.rejects(
      applyLdap(settings, async (url, { method }) => {
        if (method === 'GET') return Response.json([]);
        if (url.endsWith('/components')) {
          return new Response(null, { status: 201, headers: { Location: url + '/id' } });
        }
        if (url.includes('fedToKeycloak'))
          return Response.json({ failed: 0, added: 1, updated: 0 });
        return Response.json(failure);
      }),
      /sync failed or skipped.*triggerFullSync/,
    );
  }
});

test('an unreadable success response cannot leak its contents through a JSON parse error', async () => {
  const secret = 'example-credential';
  await assert.rejects(
    applyLdap(settings, async () => new Response(secret)),
    (err) => /invalid JSON/.test(err.message) && !err.message.includes(secret),
  );
});

test('a malformed authorization header cannot expose the admin token', async () => {
  await assert.rejects(
    applyLdap({ ...settings, KEYCLOAK_ADMIN_TOKEN: 'malformed\ntest-token' }),
    (err) => /Keycloak/.test(err.message) && !err.message.includes('test-token'),
  );
});

test('component creation must return a generated ID before installing mappers', async () => {
  await assert.rejects(
    applyLdap(settings, async (_url, { method }) =>
      method === 'GET' ? Response.json([]) : new Response(null, { status: 201 }),
    ),
    /component ID/,
  );
});
