import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execPath } from 'node:process';
import { test } from 'node:test';
import { rootCertificates } from 'node:tls';
import { URL, URLSearchParams } from 'node:url';
import { promisify } from 'node:util';
import { profileUpdate } from '../saml-profile.mjs';

const template = () => JSON.parse(readFileSync('deploy/keycloak/saml-idp.template.json', 'utf8'));
const guide = readFileSync('docs/sign-in-saml.md', 'utf8');

test('SAML uses separate SP and IdP IDs, a persistent NameID and signed, validated assertions', () => {
  const { provider } = template();
  assert.equal(provider.providerId, 'saml');
  assert.equal(provider.alias, '<ALIAS>');
  assert.equal(provider.enabled, true);
  assert.equal(provider.trustEmail, false);
  assert.equal(provider.firstBrokerLoginFlowAlias, undefined);
  assert.equal(provider.postBrokerLoginFlowAlias, 'LMS after SSO');
  const { config } = provider;
  assert.equal(config.syncMode, 'IMPORT');
  assert.equal(config.entityId, '<SP_ENTITY_ID>');
  assert.equal(config.idpEntityId, '<IDP_ENTITY_ID>');
  assert.equal(config.singleSignOnServiceUrl, '<IDP_SSO_URL>');
  assert.equal(config.signingCertificate, '<IDP_SIGNING_CERTIFICATE>');
  assert.equal(config.nameIDPolicyFormat, 'urn:oasis:names:tc:SAML:2.0:nameid-format:persistent');
  assert.equal(config.principalType, 'SUBJECT');
  assert.equal(config.allowedClockSkew, '5');
  assert.equal(config.validateSignature, 'true');
  assert.equal(config.wantAssertionsSigned, 'true');
  assert.equal(config.postBindingResponse, 'true');
  assert.equal(config.postBindingAuthnRequest, 'false');
});

test('the imported realm records admin events and the details of IdP changes', () => {
  const realm = JSON.parse(readFileSync('deploy/keycloak/lms-realm.json', 'utf8'));
  assert.equal(realm.adminEventsEnabled, true);
  assert.equal(realm.adminEventsDetailsEnabled, true);
});

test('the school sign-in hint in the guide selects the same provider as its ACS URL', () => {
  const hint = new URLSearchParams(guide.match(/`(kc_idp_hint=[\w-]+)`/)[1]);
  const acs = new URL(guide.match(/`(https:\/\/[^\s`]+\/broker\/[^/]+\/endpoint)`/)[1]);
  assert.equal(acs.pathname, `/realms/lms/broker/${hint.get('kc_idp_hint')}/endpoint`);
});

test('all four attribute importers target profile fields without assigning roles', () => {
  const { mappers } = template();
  assert.equal(mappers.length, 4);
  assert.equal(new Set(mappers.map((m) => m.name)).size, 4);
  const attributes = {};
  for (const mapper of mappers) {
    assert.ok(mapper.name);
    assert.equal(mapper.identityProviderMapper, 'saml-user-attribute-idp-mapper');
    assert.equal(
      mapper.config.syncMode,
      mapper.config['attribute.name'] === 'groups' ? 'FORCE' : 'INHERIT',
    );
    attributes[mapper.config['attribute.name']] = mapper.config['user.attribute'];
  }
  assert.deepEqual(attributes, {
    email: 'email',
    firstName: 'firstName',
    lastName: 'lastName',
    groups: undefined, // The installer supplies the target from the alias.
  });
});

test('the template contains no credentials or embedded key material', () => {
  assert.doesNotMatch(
    JSON.stringify(template()),
    /password|secret|private[._ -]?key|credential|bearer |token|api[._ -]?key|-----BEGIN|[A-Za-z0-9+/]{80}/i,
  );
});

function filledTemplate() {
  const settings = template();
  settings.provider.alias = 'school-test';
  Object.assign(settings.provider.config, {
    entityId: 'https://auth.example.org/realms/lms',
    idpEntityId: 'urn:example:school',
    singleSignOnServiceUrl: 'https://id.example.org/sso',
    signingCertificate: new X509Certificate(rootCertificates[0]).raw.toString('base64'),
  });
  return settings;
}

const flowRequest = { method: 'GET', path: '/admin/realms/lms/authentication/flows' };
const profilePath = '/admin/realms/lms/users/profile';
const brokerFlow = { alias: 'LMS after SSO', topLevel: true };
const schoolField = {
  name: 'samlGroups.school-test',
  multivalued: true,
  permissions: { view: ['admin'], edit: ['admin'] },
};
const userProfile = { attributes: [{ name: 'email' }] };
const base = '/admin/realms/lms/';
const models = base + 'clients/web/protocol-mappers/models';
const web = JSON.parse(readFileSync('deploy/keycloak/lms-realm.json', 'utf8')).clients[0];

test('school attributes must be unique, multivalued and admin-only', () => {
  for (const attributes of [
    [schoolField, schoolField],
    [{ ...schoolField, multivalued: false }],
    [{ ...schoolField, permissions: undefined }],
    [{ ...schoolField, permissions: { view: ['admin', 'user'], edit: ['admin'] } }],
    [{ ...schoolField, permissions: { view: ['admin'], edit: ['admin', 'user'] } }],
    [{ ...schoolField, permissions: { view: ['admin'], edit: [] } }],
  ]) {
    assert.throws(
      () => profileUpdate({ attributes }, ['school-test']),
      /samlGroups.school-test.*admin/i,
    );
  }
});

function adminResponses(flows) {
  return {
    [flowRequest.path]: flows,
    [profilePath]: userProfile,
    [base + 'identity-provider/instances?first=0&max=100']: [],
    [base + 'clients?clientId=lms-web']: [{ id: 'web', clientId: 'lms-web' }],
    [models]: web.protocolMappers,
    [base + 'clients/web/default-client-scopes']: [],
    [base + 'clients/web/optional-client-scopes']: [],
  };
}

async function adminApi(t, status = [], flows = [brokerFlow]) {
  const reads = adminResponses(flows);
  const calls = [];
  const server = createServer(async (req, res) => {
    let data = '';
    for await (const chunk of req) {
      data += chunk;
    }
    const call = { method: req.method, path: req.url };
    if (data) {
      call.body = JSON.parse(data);
    }
    calls.push(call);
    const read = req.method === 'GET';
    const readStatus = reads[req.url] ? 200 : 404;
    const code = read ? readStatus : (status.shift() ?? 201);
    res.writeHead(req.headers.authorization === 'Bearer test' ? code : 401);
    res.end(read ? JSON.stringify(reads[req.url]) : undefined);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const work = mkdtempSync(join(tmpdir(), 'saml-'));
  t.after(() => {
    server.close();
    rmSync(work, { recursive: true });
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  const run = (input, base = url, now) => {
    const file = join(work, 'idp.json');
    writeFileSync(file, JSON.stringify(input));
    // Move the child process clock relative to a real certificate's expiry.
    const clock = now === undefined ? [] : ['--import', `data:text/javascript,Date.now=()=>${now}`];
    return promisify(execFile)(execPath, [...clock, 'scripts/add-saml-idp.mjs', file], {
      env: { KEYCLOAK_URL: base, KEYCLOAK_ADMIN_TOKEN: 'test' },
    });
  };
  return { run, calls, reads, writes: () => calls.filter((call) => call.method !== 'GET') };
}

test('the installer attaches the selected alias and only enables a fully configured provider', async (t) => {
  const { run, writes } = await adminApi(t);
  const { provider, mappers } = filledTemplate();
  mappers[0].config['attribute.name'] = 'urn:example:mail';
  await run({ provider, mappers });
  const path = base + 'identity-provider/instances';
  mappers[3].config['user.attribute'] = schoolField.name;
  const actual = writes();
  const claim = actual.find((c) => c.path === models);
  assert.equal(claim.method, 'POST');
  assert.equal(claim.body.config['claim.name'], 'saml_groups.school-test');
  assert.equal(claim.body.config['user.attribute'], 'samlGroups.school-test');
  assert.deepEqual(actual, [
    { method: 'POST', path, body: { ...provider, enabled: false } },
    {
      method: 'PUT',
      path: profilePath,
      body: { attributes: [...userProfile.attributes, schoolField] },
    },
    claim,
    ...mappers.map((mapper) => ({
      method: 'POST',
      path: path + '/school-test/mappers',
      body: { ...mapper, identityProviderAlias: provider.alias },
    })),
    { method: 'PUT', path: path + '/school-test', body: provider },
  ]);
});

test('the installer reuses matching profile and token mappers after a partial install', async (t) => {
  const { run, writes, reads, calls } = await adminApi(t);
  await run(filledTemplate());
  reads[profilePath] = writes().find((c) => c.path === profilePath).body;
  reads[models] = [...web.protocolMappers, writes().find((c) => c.path === models).body];
  calls.length = 0;
  await run(filledTemplate());
  assert.equal(writes().length, 6);
  assert.ok(writes().every((c) => c.path.startsWith(base + 'identity-provider/')));
});

test('an unsafe profile or conflicting scope stops installation before any write', async (t) => {
  const editable = { ...schoolField, permissions: { view: ['admin'], edit: ['admin', 'user'] } };
  const { run, reads, writes } = await adminApi(t);
  reads[profilePath] = { attributes: [editable] };
  await assert.rejects(run(filledTemplate()), /samlGroups.*admin/i);
  delete reads[profilePath];
  await assert.rejects(run(filledTemplate()), /users\/profile.*404/);
  reads[profilePath] = userProfile;
  reads[base + 'clients/web/default-client-scopes'] = [{ id: 'bad', name: 'bad' }];
  reads[base + 'client-scopes/bad/protocol-mappers/models'] = [
    { config: { 'user.attribute': schoolField.name, 'claim.name': 'groups' } },
  ];
  await assert.rejects(run(filledTemplate()), /bad.*samlGroups.*groups/);
  assert.deepEqual(writes(), []);
});

test('a missing or inaccessible post-login flow stops installation before any write', async (t) => {
  for (const [flows, message] of [
    [[{ alias: 'LMS browser', topLevel: true }], /LMS after SSO.*sign-in-saml/],
    [[{ ...brokerFlow, topLevel: false }], /LMS after SSO.*sign-in-saml/],
    [null, /authentication\/flows.*404/],
  ]) {
    const { run, calls } = await adminApi(t, [], flows);
    await assert.rejects(run(filledTemplate()), message);
    assert.deepEqual(calls, [flowRequest]);
  }
});

test('the documented Entra example selects the immutable object ID independently of NameID', async (t) => {
  const { run, calls } = await adminApi(t);
  const settings = filledTemplate();
  const { config } = settings.provider;
  const example = JSON.parse(guide.match(/```json\n([\s\S]*?)\n```/)[1]);
  assert.deepEqual(example, {
    principalType: 'ATTRIBUTE',
    principalAttribute: 'http://schemas.microsoft.com/identity/claims/objectidentifier',
  });
  Object.assign(config, example);
  config.nameIDPolicyFormat = 'urn:oasis:names:tc:SAML:1.1:nameid-format:unspecified';
  config.allowedClockSkew = '10';
  await run(settings);
  assert.deepEqual(calls.find((c) => c.method === 'POST').body.config, config);
  assert.deepEqual(calls.at(-1).body.config, config);
});

test('the installer refuses mutable, missing or ambiguous principals before creating the IdP', async (t) => {
  const { run, calls } = await adminApi(t);
  for (const principal of [
    { nameIDPolicyFormat: 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress' },
    { nameIDPolicyFormat: undefined },
    { principalType: 'UNRECOGNISED' },
    { principalType: undefined },
    { principalAttribute: 'id' },
    { principalType: 'ATTRIBUTE' },
    { principalType: 'ATTRIBUTE', principalAttribute: '  ' },
    { principalType: 'ATTRIBUTE', principalAttribute: ['id'] },
    { principalType: 'ATTRIBUTE', principalAttribute: 'email' },
    { principalType: 'ATTRIBUTE', principalAttribute: 'emailAddress' },
    { principalType: 'ATTRIBUTE', principalAttribute: 'urn:example:mail' },
    { principalType: 'ATTRIBUTE', principalAttribute: 'firstName' },
    { principalType: 'ATTRIBUTE', principalAttribute: 'lastName' },
    { principalType: 'ATTRIBUTE', principalAttribute: 'urn:example:memberships' },
    ...[
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress',
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name',
      'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/upn',
      'upn',
      ' userPrincipalName ',
      'urn:oid:0.9.2342.19200300.100.1.3',
      'urn:oid:1.3.6.1.4.1.5923.1.1.1.6',
    ].map((principalAttribute) => ({ principalType: 'ATTRIBUTE', principalAttribute })),
    { principalType: 'ATTRIBUTE', principalAttribute: 'id', nameIDPolicyFormat: [] },
    { principalType: 'ATTRIBUTE', principalAttribute: 'id', nameIDPolicyFormat: ' ' },
  ]) {
    const settings = filledTemplate();
    settings.mappers[0].config['attribute.name'] = 'urn:example:mail';
    settings.mappers[3].config['attribute.name'] = 'urn:example:memberships';
    Object.assign(settings.provider.config, principal);
    await assert.rejects(run(settings), /principal|nameIDPolicyFormat/i, JSON.stringify(principal));
  }
  assert.deepEqual(calls, []);
});

test('the installer enforces the provider fields and login defaults for the shared realm', async (t) => {
  const { run, calls } = await adminApi(t);
  for (const [field, value] of [
    ['trustEmail', true],
    ['trustEmail', 'false'],
    ['trustEmail', undefined],
    ['providerId', 'oidc'],
    ['enabled', false],
    ['firstBrokerLoginFlowAlias', 'custom'],
    ['firstBrokerLoginFlowAlias', ''],
    ['postBrokerLoginFlowAlias', undefined],
    ['postBrokerLoginFlowAlias', 'LMS browser'],
    ['postBrokerLoginFlowAlias', ''],
    ['linkOnly', true],
  ]) {
    const settings = filledTemplate();
    settings.provider[field] = value;
    await assert.rejects(run(settings), new RegExp(field));
  }
  assert.deepEqual(calls, []);
});

test('the installer refuses extra or retargeted mappers and login-time profile overrides', async (t) => {
  const { run, calls } = await adminApi(t);
  const roleMapper = { name: 'Role', identityProviderMapper: 'hardcoded-role', config: {} };
  for (const change of [
    (m) => m.push(roleMapper),
    (m) => m.push(m[0]),
    (m) => (m[0].identityProviderMapper = 'hardcoded-role'),
    (m) => (m[0].config['user.attribute'] = 'username'),
    (m) => (m[1] = m[0]),
    (m) => (m[0].config['attribute.name'] = 'groups'),
    (m) => {
      m[0].config['attribute.name'] = 'firstName';
      m[1].config['attribute.name'] = 'email';
    },
    (m) => ([m[0].config, m[1].config] = [m[1].config, m[0].config]),
    (m) => (m[0].config.syncMode = 'FORCE'),
    (m) => (m[3].config.syncMode = 'INHERIT'),
    (m) => (m[3].config['user.attribute'] = 'samlGroups.other'),
    (m) => (m[0].config['attribute.friendly.name'] = 'other'),
    (m) => (m[0].identityProviderAlias = 'other'),
  ]) {
    const settings = filledTemplate();
    change(settings.mappers);
    await assert.rejects(run(settings), /mapper/i, change.toString());
  }
  assert.deepEqual(calls, []);
});

test('rotation accepts and prints the SHA-256 fingerprint of each certificate', async (t) => {
  const { run, calls } = await adminApi(t);
  const settings = filledTemplate();
  const [oldCert, newCert] = rootCertificates
    .slice(0, 2)
    .map((pem) => new X509Certificate(pem).raw.toString('base64'));
  settings.provider.config.signingCertificate = `${oldCert},${newCert}`;
  const { stdout } = await run(settings);
  for (const pem of rootCertificates.slice(0, 2)) {
    assert.ok(stdout.includes(new X509Certificate(pem).fingerprint256));
  }
  assert.match(stdout, /SHA-256/);
  assert.equal(calls.at(-1).body.config.signingCertificate, `${oldCert},${newCert}`);

  const broken = filledTemplate();
  broken.provider.config.signingCertificate = `${oldCert},invalid`;
  const { run: runBroken, calls: brokenCalls } = await adminApi(t);
  await assert.rejects(runBroken(broken), /signingCertificate/);
  assert.deepEqual(brokenCalls, []);
});

test('expired and expiring certificates warn without blocking installation', async (t) => {
  const { run, calls } = await adminApi(t);
  const expires = new X509Certificate(rootCertificates[0]).validToDate.getTime();
  const day = 24 * 60 * 60 * 1000;
  for (const [daysLeft, warning] of [
    [-1, /warn.*expired/i],
    [30, /warn.*expires within 30 days/i],
    [31, /^$/],
  ]) {
    const { stderr } = await run(filledTemplate(), undefined, expires - daysLeft * day);
    assert.match(stderr, warning);
    assert.equal(calls.at(-1).method, 'PUT');
    assert.equal(calls.at(-1).body.enabled, true);
  }
});

test('an existing alias is never overwritten', async (t) => {
  const { run, writes } = await adminApi(t, [409]);
  await assert.rejects(run(filledTemplate()), (error) => {
    assert.match(error.stderr, /409/);
    assert.doesNotMatch(error.stderr, /DELETE/);
    return true;
  });
  assert.equal(writes().length, 1);
  assert.equal(writes()[0].method, 'POST');
});

for (const [step, statuses] of [
  ['profile PUT', [201, 400]],
  ['mapper POST', [201, 200, 400]],
  ['final PUT', [201, 200, 201, 201, 201, 201, 201, 503]],
]) {
  test(`a failed ${step} stops and explains how to remove the disabled provider and retry`, async (t) => {
    const { run, writes } = await adminApi(t, [...statuses]);
    await assert.rejects(run(filledTemplate()), (error) => {
      assert.match(error.stderr, new RegExp(`HTTP ${statuses.at(-1)}`));
      assert.match(error.stderr, /disabled/);
      assert.match(error.stderr, /DELETE identity-provider\/instances\/school-test/);
      assert.match(error.stderr, /rerun/i);
      return true;
    });
    assert.equal(writes().length, statuses.length);
    assert.equal(writes()[0].body.enabled, false);
    assert.equal(writes().at(-1).method, step.endsWith('PUT') ? 'PUT' : 'POST');
  });
}

test('the installer requires admin credentials and a settings file', async () => {
  await assert.rejects(
    promisify(execFile)(execPath, ['scripts/add-saml-idp.mjs'], { env: {} }),
    /KEYCLOAK_URL and KEYCLOAK_ADMIN_TOKEN/,
  );
});

test('reserved and dotted aliases are refused before any admin request', async (t) => {
  const { run, calls } = await adminApi(t);
  for (const alias of ['__proto__', 'constructor', 'prototype', 'school.example']) {
    const settings = filledTemplate();
    settings.provider.alias = alias;
    await assert.rejects(run(settings), /alias/i);
  }
  assert.deepEqual(calls, []);
});

test('incomplete or unsafe settings fail before any admin request', async (t) => {
  const { run, calls } = await adminApi(t);
  await assert.rejects(run(template()), /alias/i);
  await assert.rejects(run(filledTemplate(), 'http://auth.example.org'), /HTTPS/);
  for (const [field, value] of Object.entries({
    idpEntityId: '<IDP_ENTITY_ID>',
    entityId: '',
    singleSignOnServiceUrl: 'http://id.example.org',
    signingCertificate: 'invalid',
    validateSignature: 'false',
    wantAssertionsSigned: 'false',
    firstBrokerLoginFlowAlias: 'custom',
    postBrokerLoginFlowAlias: 'custom',
    unknownSetting: 'true',
    syncMode: 'FORCE',
    postBindingAuthnRequest: 'true',
    postBindingResponse: 'false',
    allowedClockSkew: '-1',
  })) {
    const settings = filledTemplate();
    settings.provider.config[field] = value;
    await assert.rejects(run(settings), new RegExp(field));
  }
  // Keycloak turns seconds into milliseconds in a 32-bit int, so a large value wraps around.
  for (const value of ['301', '2147484']) {
    const settings = filledTemplate();
    settings.provider.config.allowedClockSkew = value;
    await assert.rejects(run(settings), /allowedClockSkew/);
  }
  const missingMapper = filledTemplate();
  missingMapper.mappers.pop();
  await assert.rejects(run(missingMapper), /mapper/);
  const missingClaim = filledTemplate();
  missingClaim.mappers[0].config['attribute.name'] = ' ';
  await assert.rejects(run(missingClaim), /mapper for email/);
  assert.deepEqual(calls, []);
});
