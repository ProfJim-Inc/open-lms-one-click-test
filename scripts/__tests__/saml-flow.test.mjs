import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { applySamlFlow } from '../apply-saml-flow.mjs';

const env = { KEYCLOAK_URL: 'https://auth.example.test/', KEYCLOAK_ADMIN_TOKEN: 'test-token' };
const template = JSON.parse(readFileSync('deploy/keycloak/lms-realm.json', 'utf8'));
const root = 'LMS after SSO';
const instances = 'identity-provider/instances';
const flows = 'authentication/flows';
const models = 'clients/web/protocol-mappers/models';
const profilePath = 'users/profile';
const action = 'authentication/required-actions/CONFIGURE_TOTP';
const apply = ['--apply', 'one'];
const groupImport = (alias, overrides = {}) => ({
  name: 'Groups',
  identityProviderMapper: 'saml-user-attribute-idp-mapper',
  config: {
    'user.attribute': `samlGroups.${alias}`,
    'attribute.name': 'groups',
    syncMode: 'FORCE',
    ...overrides,
  },
});
const attribute = (alias) => ({
  name: `samlGroups.${alias}`,
  multivalued: true,
  permissions: { view: ['admin'], edit: ['admin'] },
});
const localClaim = { 'user.attribute': 'samlGroups.one', 'claim.name': 'groups' };

// Keycloak resets these when a realm update leaves them out.
const defaults = {
  oauth2DeviceCodeLifespan: 600,
  oauth2DevicePollingInterval: 5,
  attributes: { cibaExpiresIn: '120', parRequestUriLifespan: '60' },
};
const putRealm = (realm, body) => Object.assign(realm, structuredClone(defaults), body);

function fake(run = applySamlFlow) {
  const calls = [];
  const realm = {
    ...structuredClone(defaults),
    browserFlow: 'LMS browser',
    otpPolicyLookAheadWindow: 2,
    otpPolicyDigits: 8,
  };
  const setup = {
    alias: 'CONFIGURE_TOTP',
    providerId: 'CONFIGURE_TOTP',
    name: 'Configure OTP',
    enabled: false,
    defaultAction: true,
    priority: 77,
    config: { keep: 'yes' },
  };
  const providers = ['one', 'two', 'other'].map((alias) => ({
    alias,
    providerId: alias === 'other' ? 'oidc' : 'saml',
    trustEmail: false,
    enabled: false,
    config: { clientSecret: '**********', custom: 'private-setting' },
    firstBrokerLoginFlowAlias: 'custom',
    displayName: 'Example',
  }));
  const state = { calls, realm, setup, providers, mappers: [], flows: [], configs: {}, steps: [] };
  state.profile = { attributes: [{ name: 'email' }], groups: [{ name: 'custom' }] };
  state.imports = { one: [], two: [], other: [] };
  state.scopes = { default: [], optional: [] };
  const created = (id) =>
    new Response(null, {
      status: 201,
      headers: { Location: 'https://auth.example.test/new/' + id },
    });
  const done = () => new Response(null, { status: 204 });
  const missing = () => new Response(null, { status: 404 });
  const json = (value) => (value ? Response.json(value) : missing());
  async function request(url, options) {
    const base = env.KEYCLOAK_URL + 'admin/realms/lms';
    assert.ok(url.startsWith(base));
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(options.redirect, 'error');
    const path = decodeURIComponent(url.slice(base.length).replace(/^\//, ''));
    const { method } = options;
    const body = options.body && JSON.parse(options.body);
    calls.push({ method, path, body });
    const override = state.intercept?.(method, path, body);
    if (override) return override;
    const id = path.split('/').at(-1);
    if (method === 'GET') {
      if (path.startsWith(instances + '/') && path.endsWith('/mappers')) {
        return json(state.imports[path.split('/')[2]] ?? []);
      }
      if (!path) return json(realm);
      if (path === profilePath) {
        return json(state.profile);
      }
      if (path === 'roles/lms-admin') return json({ name: 'lms-admin' });
      if (path === 'clients?clientId=lms-web') return json([{ id: 'web', clientId: 'lms-web' }]);
      if (path === models) return json(state.mappers);
      for (const [kind, mappers] of Object.entries(state.scopes)) {
        if (path === `clients/web/${kind}-client-scopes`) {
          return json([{ id: kind, name: kind }]);
        }
        if (path === `client-scopes/${kind}/protocol-mappers/models`) {
          return json(mappers);
        }
      }
      if (path === models + '/mapper') return json(state.mappers[0]);
      if (path === action) return json(state.setup);
      if (path === 'authentication/unregistered-required-actions')
        return json([{ providerId: 'CONFIGURE_TOTP', name: 'Configure OTP' }]);
      if (path.startsWith(instances + '?')) {
        const params = new URL(url).searchParams;
        const first = Number(params.get('first'));
        return json(
          providers
            .slice(first, first + Number(params.get('max')))
            .map(({ alias, providerId }) => ({ alias, providerId })),
        );
      }
      if (path.startsWith(instances + '/')) return json(providers.find((p) => p.alias === id));
      if (path === flows) return json(state.flows.filter((f) => f.topLevel));
      if (path.endsWith('/executions')) {
        const parent = state.flows.find((f) => f.alias === path.split('/')[2]);
        if (!parent) return missing();
        function rows(flowId, level) {
          return state.steps
            .filter((s) => s.parentFlow === flowId)
            .sort((a, b) => a.priority - b.priority)
            .flatMap((s) => [{ ...s, level }, ...(s.flowId ? rows(s.flowId, level + 1) : [])]);
        }
        return json(rows(parent.id, 0));
      }
      if (path.startsWith(flows + '/')) return json(state.flows.find((f) => f.id === id));
      if (path.startsWith('authentication/config/')) return json(state.configs[id]);
    }
    if (method === 'POST') {
      if (path === models) {
        const key = 'mapper' + state.mappers.length;
        state.mappers.push({ ...body, id: key });
        return created(key);
      }
      if (path === 'authentication/register-required-action') {
        state.setup = { ...body, alias: body.providerId, enabled: true, defaultAction: false };
        return done();
      }
      if (path === flows) {
        state.flows.push({ ...body, id: 'root' });
        return created('root');
      }
      const stepId = 'step' + state.steps.length;
      if (path.endsWith('/executions/flow')) {
        const parent = state.flows.find((f) => f.alias === path.split('/')[2]);
        const flowId = 'child' + state.flows.length;
        state.flows.push({ id: flowId, alias: body.alias, providerId: body.type, topLevel: false });
        state.steps.push({
          id: stepId,
          flowId,
          parentFlow: parent.id,
          authenticationFlow: true,
          displayName: body.alias,
          priority: body.priority,
          requirement: 'DISABLED',
        });
        return created(flowId);
      }
      if (path === 'authentication/executions') {
        state.steps.push({
          id: stepId,
          parentFlow: body.parentFlow,
          providerId: body.authenticator,
          priority: body.priority,
          requirement: body.requirement,
        });
        return created(stepId);
      }
      if (path.endsWith('/config')) {
        const step = state.steps.find((s) => s.id === path.split('/')[2]);
        step.authenticationConfig = 'config' + step.id;
        state.configs[step.authenticationConfig] = body;
        return created(step.authenticationConfig);
      }
    }
    if (method === 'PUT') {
      if (!path) putRealm(realm, body);
      else if (path === action) state.setup = body;
      else if (path === profilePath) {
        state.profile = body;
      } else if (path === models + '/mapper') state.mappers[0] = body;
      else if (path.startsWith(instances + '/'))
        providers[providers.findIndex((p) => p.alias === id)] = body;
      else if (path.endsWith('/executions'))
        Object.assign(
          state.steps.find((s) => s.id === body.id),
          { requirement: body.requirement, priority: body.priority },
        );
      else throw new Error(path);
      return done();
    }
    if (method === 'DELETE') {
      if (path === flows + '/root') Object.assign(state, { flows: [], configs: {}, steps: [] });
      else if (path.startsWith(models + '/'))
        state.mappers = state.mappers.filter((m) => m.id !== id);
      else if (path === action) state.setup = undefined;
      else throw new Error(path);
      return done();
    }
    throw new Error(method + ' ' + path);
  }
  state.run = (args = apply, settings = env) => run(settings, args, request);
  state.writes = () => calls.filter((c) => c.method !== 'GET');
  return state;
}

test('preview lists changes, and apply verifies the complete realm flow before updating only named providers', async () => {
  const s = fake();
  const original = structuredClone(s.providers);
  const plan = await s.run(['one']);
  for (const pattern of [
    /LMS after SSO/,
    /one/,
    /CONFIGURE_TOTP/,
    /otpPolicyDigits/,
    /Authentication methods/,
    /saml_idp/,
    /--apply/,
  ])
    assert.match(plan, pattern);
  assert.doesNotMatch(plan, /test-token|private-setting/);
  assert.deepEqual(s.writes(), []);
  const output = await s.run();
  assert.match(output, /end existing admin sessions/i);
  assert.deepEqual(s.providers, [
    { ...original[0], postBrokerLoginFlowAlias: root },
    ...original.slice(1),
  ]);
  assert.deepEqual(s.setup, {
    ...s.setup,
    enabled: true,
    defaultAction: false,
    priority: 77,
    config: { keep: 'yes' },
  });
  assert.deepEqual(
    s.mappers.map(({ id: _id, ...m }) => m),
    template.clients[0].protocolMappers.filter((m) => m.config['claim.name'] !== 'groups'),
  );
  const policy = Object.fromEntries(
    Object.entries(template).filter(([key]) => key.startsWith('otpPolicy')),
  );
  assert.deepEqual(s.writes().find((c) => !c.path).body, {
    ...policy,
    ...defaults,
  });
  assert.equal(s.flows.length, 3);
  for (const f of s.flows) {
    const expected = template.authenticationFlows.find((t) => t.alias === f.alias);
    const steps = s.steps.filter((step) => step.parentFlow === f.id);
    assert.equal(steps.length, expected.authenticationExecutions.length);
    for (const [i, step] of steps.entries()) {
      const exp = expected.authenticationExecutions[i];
      assert.equal(step.displayName ?? step.providerId, exp.flowAlias ?? exp.authenticator);
      assert.equal(step.requirement, exp.requirement);
      assert.equal(step.priority, exp.priority);
      assert.deepEqual(
        s.configs[step.authenticationConfig],
        template.authenticatorConfig.find((c) => c.alias === exp.authenticatorConfig),
      );
    }
  }
  const lastConfig = s.calls.findLastIndex(
    (c) => c.method === 'POST' && c.path.endsWith('/config'),
  );
  const bind = s.calls.findIndex((c) => c.method === 'PUT' && c.path.startsWith(instances));
  assert.equal(
    s.calls.slice(lastConfig + 1, bind).filter((c) => c.path.startsWith('authentication/config/'))
      .length,
    3,
  );
  s.calls.length = 0;
  assert.match(await s.run(), /no changes/i);
  assert.deepEqual(s.writes(), []);
});

test('all SAML pages use full representations, bind only SAML providers and repair the AMR flag in place', async () => {
  const s = fake();
  s.providers.splice(
    1,
    0,
    ...Array.from({ length: 100 }, (_, i) => ({ providerId: 'oidc', alias: 'skip' + i })),
  );
  s.mappers.push({
    ...template.clients[0].protocolMappers[0],
    id: 'mapper',
    config: { 'access.token.claim': 'false', keep: 'true' },
  });
  s.setup = undefined;
  await s.run(['--all-saml', '--apply']);
  assert.deepEqual(
    s.providers.filter((p) => p.postBrokerLoginFlowAlias === root).map((p) => p.alias),
    ['one', 'two'],
  );
  assert.equal(s.providers[0].config.custom, 'private-setting');
  assert.equal(s.setup.enabled, true);
  assert.deepEqual(s.mappers[0].config, { 'access.token.claim': 'true', keep: 'true' });
  assert.equal(s.mappers.length, 2);
});

function checkGroupMappers(mappers, aliases) {
  for (const alias of aliases) {
    const claim = 'saml_groups.' + alias;
    const matches = mappers.filter((m) => m.config['claim.name'] === claim);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].protocolMapper, 'oidc-usermodel-attribute-mapper');
    assert.deepEqual(matches[0].config, {
      'user.attribute': `samlGroups.${alias}`,
      'claim.name': claim,
      multivalued: 'true',
      'aggregate.attrs': 'false',
      'jsonType.label': 'String',
      'access.token.claim': 'true',
      'id.token.claim': 'false',
      'userinfo.token.claim': 'false',
      'introspection.token.claim': 'false',
    });
  }
}

test('two schools get separate profile attributes and access token lists exactly once', async () => {
  const s = fake();
  s.providers[0].alias = 'school-1';
  s.providers[1].alias = 'school_1';
  const aliases = ['school-1', 'school_1'];
  for (const alias of aliases) {
    s.imports[alias] = [groupImport(alias)];
  }
  const other = {
    name: 'Department',
    config: { 'user.attribute': 'department', 'claim.name': 'department' },
  };
  s.mappers.push(other);
  s.scopes.default.push({ config: { 'claim.name': 'groups', 'user.attribute': 'local' } });
  const before = globalThis.structuredClone(s.profile);
  const plan = await s.run(['--all-saml']);
  assert.match(plan, /samlGroups\.school-1/);
  assert.match(plan, /saml_groups\.school_1/);
  assert.deepEqual(s.writes(), []);
  await s.run(['--apply', '--all-saml']);
  assert.equal(s.writes().filter((c) => c.path === profilePath).length, 1);
  assert.deepEqual(s.profile, {
    ...before,
    attributes: [...before.attributes, ...aliases.map(attribute)],
  });
  assert.deepEqual(s.mappers[0], other);
  checkGroupMappers(s.mappers, aliases);
  s.calls.length = 0;
  assert.match(await s.run(['--apply', '--all-saml']), /no changes/i);
  assert.deepEqual(s.writes(), []);
});

test('a matching token mapper cannot be repointed to another school', async () => {
  const s = fake();
  s.imports.one.push(groupImport('one'));
  await s.run();
  const mapper = s.mappers.find((m) => m.config['claim.name'] === 'saml_groups.one');
  mapper.config['user.attribute'] = 'samlGroups.two';
  s.calls.length = 0;
  await assert.rejects(s.run(), /Conflicting.*saml_groups.one/);
  assert.deepEqual(s.writes(), []);
});

test('a partial upgrade checks an already published school without changing it', async () => {
  const s = fake();
  s.imports.one.push(groupImport('one'));
  s.imports.two.push(groupImport('two'));
  await s.run();
  assert.deepEqual(
    s.profile.attributes.map((a) => a.name),
    ['email', 'samlGroups.one'],
  );
  s.calls.length = 0;
  s.profile.attributes[1].permissions.edit.push('user');
  await assert.rejects(s.run(['--apply', 'two']), /samlGroups.one.*admin/);
  assert.deepEqual(s.writes(), []);
});

test('a profile edit during setup is never overwritten', async () => {
  const s = fake();
  s.imports.one.push(groupImport('one'));
  s.intercept = (method, path) => {
    if (method === 'POST' && path === flows) {
      s.profile.attributes.push({ name: 'newField' });
    }
  };
  await assert.rejects(s.run(), /profile.*changed/i);
  assert.equal(s.profile.attributes.at(-1).name, 'newField');
  assert.ok(!s.writes().some((c) => c.path === profilePath));
});

test('rolls back profile and client mappers if binding fails', async () => {
  const s = fake();
  const before = globalThis.structuredClone(s.profile);
  s.imports.one.push(groupImport('one'));
  s.intercept = (m, p) =>
    m === 'PUT' && p === instances + '/one' && new Response(null, { status: 500 });
  await assert.rejects(s.run(), /500/);
  assert.deepEqual(s.profile, before);
  assert.deepEqual(s.mappers, []);
});

test('all-saml refuses group writers whose aliases cannot form a mapping', async () => {
  const s = fake();
  s.providers[0].alias = 'school.example';
  s.imports['school.example'] = [groupImport('school.example')];
  await assert.rejects(s.run(['--apply', '--all-saml']), /school.example.*alias/i);
  assert.deepEqual(s.writes(), []);
});

test('invalid environment or ambiguous provider selection never contacts Keycloak', async () => {
  const s = fake();
  for (const args of [[], ['--apply'], ['--all-saml', 'one'], ['--write'], ['../one']])
    await assert.rejects(s.run(args), /Usage/);
  for (const settings of [
    {},
    { ...env, KEYCLOAK_ADMIN_TOKEN: ' ' },
    { ...env, KEYCLOAK_URL: 'http://example.test' },
  ])
    await assert.rejects(s.run(apply, settings), /KEYCLOAK/);
  assert.deepEqual(s.calls, []);
});

for (const [name, change, reason] of [
  [
    'role',
    (s) => {
      s.intercept = (_, p) => p === 'roles/lms-admin' && new Response(null, { status: 404 });
    },
    /role.*lms-admin/i,
  ],
  [
    'browser binding',
    (s) => {
      s.realm.browserFlow = 'browser';
    },
    /LMS browser/,
  ],
  [
    'trust email',
    (s) => {
      s.providers[1].trustEmail = true;
    },
    /two.*trust email/i,
  ],
  [
    'other flow',
    (s) => {
      s.providers[1].postBrokerLoginFlowAlias = 'custom';
    },
    /two.*custom/,
  ],
  ['unknown alias', (s) => s.providers.splice(1, 1), /two/],
  [
    'non-SAML',
    (s) => {
      s.providers[1].providerId = 'oidc';
    },
    /two.*SAML/,
  ],
  [
    'client',
    (s) => {
      s.intercept = (_, p) => p.startsWith('clients?') && Response.json([]);
    },
    /lms-web/,
  ],
  [
    'user-editable SAML groups',
    (s) => {
      s.imports.one.push(groupImport('one'));
      const field = attribute('one');
      field.permissions.edit.push('user');
      s.profile.attributes.push(field);
    },
    /samlGroups.one.*admin/i,
  ],
  ...[
    'saml-advanced-group-idp-mapper',
    'oidc-advanced-group-idp-mapper',
    'oidc-hardcoded-group-idp-mapper',
  ].map((identityProviderMapper) => [
    identityProviderMapper,
    (s) => s.imports.one.push({ identityProviderMapper }),
    /one.*Keycloak group/i,
  ]),
  ...['default', 'optional'].map((kind) => [
    kind + ' scope exposing school groups as ordinary groups',
    (s) => s.scopes[kind].push({ config: localClaim }),
    new RegExp(kind + '.*samlGroups.one.*groups'),
  ]),
  [
    'scope overwriting the session school',
    (s) => s.scopes.default.push({ config: { 'claim.name': 'saml_idp' } }),
    /saml_idp.*default/,
  ],
  [
    'direct school groups exposed as local paths',
    (s) => s.mappers.push({ config: localClaim }),
    /samlGroups.one.*groups/,
  ],
  [
    'legacy shared group importer',
    (s) => s.imports.one.push(groupImport('one', { 'user.attribute': 'samlGroups' })),
    /one.*samlGroups\.one/,
  ],
  [
    'legacy hardcoded source',
    (s) =>
      s.imports.one.push({
        identityProviderMapper: 'hardcoded-attribute-idp-mapper',
        config: { attribute: 'samlGroupsIdp' },
      }),
    /one.*samlGroupsIdp/,
  ],
  ...['saml_groups', 'saml_groups_idp', 'saml_groups.one', 'saml_idp'].map((claim) => [
    'conflicting ' + claim,
    (s) => {
      s.imports.one.push(groupImport('one'));
      s.mappers.push({
        name: 'Other',
        config: { 'claim.name': claim, 'user.attribute': 'samlGroups.two' },
      });
    },
    new RegExp('Conflicting.*' + claim),
  ]),
  [
    'another broker writing a reserved school attribute',
    (s) =>
      s.imports.other.push({
        identityProviderMapper: 'oidc-user-attribute-idp-mapper',
        config: { 'user.attribute': attribute('one').name },
      }),
    /other.*samlGroups/i,
  ],
  [
    'a profile default that invents school membership',
    (s) => {
      s.imports.one.push(groupImport('one'));
      s.profile.attributes.push({ ...attribute('one'), defaultValue: 'Staff' });
    },
    /samlGroups.one.*default/i,
  ],
  [
    'writing another school’s attribute',
    (s) => s.imports.one.push(groupImport('two')),
    /one.*samlGroups.one/,
  ],
  [
    'duplicate group importers',
    (s) => s.imports.one.push(groupImport('one'), groupImport('one')),
    /one.*attribute/i,
  ],
  [
    'missing SAML source attribute',
    (s) => s.imports.one.push(groupImport('one', { 'attribute.name': ' ' })),
    /one.*attribute/i,
  ],
  [
    'two SAML source attributes',
    (s) => s.imports.one.push(groupImport('one', { 'attribute.friendly.name': 'extra' })),
    /one.*attribute/i,
  ],
  [
    'non-refreshing school memberships',
    (s) => s.imports.one.push(groupImport('one', { syncMode: 'IMPORT' })),
    /one.*FORCE/,
  ],
  [
    'mapper name conflict',
    (s) => s.mappers.push({ name: 'Authentication methods', protocolMapper: 'other' }),
    /Authentication methods/,
  ],
  [
    'subflow collision',
    (s) => s.flows.push({ alias: 'LMS SSO admin OTP', topLevel: false, id: 'existing' }),
    /LMS SSO admin OTP/,
  ],
]) {
  test('preflight stops before any write for ' + name, async () => {
    const s = fake();
    change(s);
    await assert.rejects(s.run([...apply, 'two']), reason);
    assert.deepEqual(s.writes(), []);
  });
}

for (const [name, change, reason] of [
  [
    'order',
    (s) => {
      s.steps[0].priority = 40;
    },
    /allow-access-authenticator/,
  ],
  [
    'type',
    (s) => {
      s.flows[1].providerId = 'form-flow';
    },
    /providerId/,
  ],
  [
    'requirement',
    (s) => {
      s.steps[1].requirement = 'DISABLED';
    },
    /requirement/,
  ],
  ['extra step', (s) => s.steps.push({ ...s.steps.at(-1) }), /extra|count/i],
  [
    'role condition',
    (s) => {
      Object.values(s.configs)[0].config.negate = 'true';
    },
    /negate/,
  ],
  [
    'evidence',
    (s) => {
      Object.values(s.configs)[1].config['default.reference.maxAge'] = '1';
    },
    /maxAge/,
  ],
  [
    'unexpected voluntary evidence',
    (s) => {
      s.steps.at(-1).authenticationConfig = s.steps[3].authenticationConfig;
    },
    /config/i,
  ],
]) {
  test('explains drift without changing the existing flow or provider: ' + name, async () => {
    const s = fake();
    await s.run();
    s.calls.length = 0;
    change(s);
    await assert.rejects(s.run(['--apply', 'two']), reason);
    assert.deepEqual(s.writes(), []);
  });
}

test('creation conflict never deletes a flow by name', async () => {
  const s = fake();
  s.intercept = (m, p) => m === 'POST' && p === flows && new Response(null, { status: 409 });
  await assert.rejects(s.run(), /409/);
  assert.deepEqual(
    s.writes().map((c) => c.method),
    ['POST'],
  );
});

for (const failure of ['execution', 'readback', 'mapper', 'second provider']) {
  test('rolls back only this run on failure at ' + failure, async () => {
    const s = fake();
    Object.assign(s.realm, {
      otpPolicyType: 'totp',
      otpPolicyAlgorithm: 'HmacSHA1',
      otpPolicyPeriod: 30,
    });
    const before = structuredClone([s.realm, s.setup, s.providers]);
    s.intercept = (method, path) => {
      if (failure === 'readback' && path.startsWith('authentication/config/'))
        return Response.json({ alias: 'incorrect', config: {} });
      if (
        (failure === 'execution' && path.endsWith('/config')) ||
        (failure === 'mapper' && method === 'POST' && path === models) ||
        (failure === 'second provider' && method === 'PUT' && path === instances + '/two')
      )
        return new Response('private-setting', { status: 500 });
    };
    await assert.rejects(s.run([...apply, 'two']), failure === 'readback' ? /alias/ : /500/);
    assert.deepEqual([s.realm, s.setup, s.providers], before);
    assert.deepEqual(s.flows, []);
    assert.deepEqual(s.mappers, []);
    if (failure !== 'second provider')
      assert.ok(!s.writes().some((c) => c.path.startsWith(instances)));
    assert.ok(!s.writes().some((c) => c.method === 'DELETE' && c.path.startsWith(instances)));
  });
}

test('request errors, invalid JSON and HTTP failures never echo headers, settings or response bodies', async () => {
  for (const response of [
    () => {
      throw Error(env.KEYCLOAK_ADMIN_TOKEN);
    },
    () => new Response('private-setting'),
    () => new Response('private-setting', { status: 403 }),
  ]) {
    const s = fake();
    s.intercept = response;
    await assert.rejects(
      s.run(),
      (error) =>
        /Keycloak GET/.test(error.message) && !/test-token|private-setting/.test(error.message),
    );
  }
});

test('prepares a realm without providers, then binds a new alias just once', async () => {
  const s = fake();
  const [one] = s.providers.splice(0, 2);
  await s.run(['--apply', '--all-saml']);
  assert.equal(s.flows[0].alias, root);
  assert.ok(!s.writes().some((c) => c.path.startsWith(instances)));
  s.providers.push(one);
  s.calls.length = 0;
  await s.run([...apply, 'one']);
  assert.deepEqual(
    s.writes().map((c) => c.path),
    [instances + '/one'],
  );
});

test('an ambiguous create never leads to deleting by alias', async () => {
  const s = fake();
  s.intercept = (m, p) => m === 'POST' && p === flows && new Response(null, { status: 201 });
  await assert.rejects(s.run(), /ID.*admin events/);
  assert.deepEqual(
    s.writes().map((c) => c.method),
    ['POST'],
  );
});

test('a failed provider update leaves a pre-existing verified flow alone', async () => {
  const s = fake();
  await s.run();
  s.calls.length = 0;
  s.intercept = (m, p) =>
    m === 'PUT' && p === instances + '/two' && new Response(null, { status: 403 });
  await assert.rejects(s.run(['--apply', 'two']), /403/);
  assert.deepEqual(
    s.writes().map((c) => c.path),
    [instances + '/two'],
  );
});

test('a lost PUT response restores the provider before deleting the flow', async () => {
  const s = fake();
  const before = structuredClone(s.providers);
  s.intercept = (m, p, body) => {
    if (m === 'PUT' && p === instances + '/one' && body.postBrokerLoginFlowAlias) {
      s.providers[0] = body;
      throw Error('lost response');
    }
  };
  await assert.rejects(s.run(), /Keycloak PUT/);
  assert.deepEqual(s.providers, before);
  assert.deepEqual(s.flows, []);
});

for (const [name, target] of [
  ['OTP policy', ''],
  ['Configure OTP action', action],
  ['AMR mapper', models + '/mapper'],
]) {
  const held = (s) => structuredClone([s.realm, s.setup, s.mappers]);
  const prepare = () => {
    const s = fake();
    s.mappers.push({
      id: 'mapper',
      name: 'Authentication methods',
      protocol: 'openid-connect',
      protocolMapper: 'oidc-amr-mapper',
      config: {},
    });
    return s;
  };
  test('a lost PUT response also restores the ' + name, async () => {
    const s = prepare();
    const before = held(s);
    let lost = false;
    s.intercept = (m, p, body) => {
      if (lost || m !== 'PUT' || p !== target) return;
      lost = true;
      if (!target) putRealm(s.realm, body);
      else if (target === action) s.setup = body;
      else s.mappers[0] = body;
      throw Error('lost response');
    };
    await assert.rejects(s.run(), /Keycloak PUT/);
    assert.ok(lost);
    // The fake realm keeps policy keys it did not have before. Real Keycloak always has them all.
    const [realm, ...rest] = held(s);
    for (const [key, value] of Object.entries(before[0])) assert.deepEqual(realm[key], value);
    assert.deepEqual(rest, before.slice(1));
    assert.deepEqual(s.flows, []);
  });
  test('an update that never reached Keycloak is not undone: ' + name, async () => {
    const s = prepare();
    const before = held(s);
    s.intercept = (m, p) => m === 'PUT' && p === target && new Response(null, { status: 500 });
    await assert.rejects(s.run(), /500/);
    if (target) assert.deepEqual(held(s).slice(1), before.slice(1));
    assert.equal(s.writes().filter((c) => c.method === 'PUT' && c.path === target).length, 1);
    assert.deepEqual(s.flows, []);
  });
}

test('changing and undoing the OTP policy keeps device sign-in, CIBA and PAR settings', async () => {
  const other = {
    oauth2DeviceCodeLifespan: 700,
    oauth2DevicePollingInterval: 7,
    attributes: { cibaExpiresIn: '150', parRequestUriLifespan: '90' },
  };
  const held = (s) => Object.fromEntries(Object.keys(other).map((key) => [key, s.realm[key]]));
  const applied = fake();
  Object.assign(applied.realm, structuredClone(other));
  await applied.run();
  assert.equal(applied.realm.otpPolicyDigits, 6);
  assert.deepEqual(held(applied), other);

  const undone = fake();
  Object.assign(undone.realm, structuredClone(other));
  undone.intercept = (m, p) =>
    m === 'PUT' && p === instances + '/one' && new Response(null, { status: 403 });
  await assert.rejects(undone.run(), /403/);
  assert.equal(undone.realm.otpPolicyDigits, 8);
  assert.deepEqual(held(undone), other);
});

test('a provider changed since preview is never overwritten', async () => {
  const s = fake();
  s.intercept = (m, p) => {
    if (m === 'POST' && p === models) s.providers[0].postBrokerLoginFlowAlias = 'custom';
  };
  await assert.rejects(s.run(), /one.*changed/i);
  assert.equal(s.providers[0].postBrokerLoginFlowAlias, 'custom');
  assert.ok(!s.writes().some((c) => c.path.startsWith(instances)));
});

test('rollback failure reports recovery and retains a flow that might still be in use', async () => {
  const s = fake();
  s.intercept = (m, p, body) => {
    if (
      m === 'PUT' &&
      (p === instances + '/two' || (p === instances + '/one' && !body.postBrokerLoginFlowAlias))
    )
      return new Response(null, { status: 500 });
  };
  await assert.rejects(s.run([...apply, 'two']), /Rollback failed.*admin events/);
  assert.equal(s.providers[0].postBrokerLoginFlowAlias, root);
  assert.equal(s.flows[0].alias, root);
});

test('a duplicate AMR mapper or unavailable OTP action blocks all changes', async () => {
  const s = fake();
  s.mappers.push(...template.clients[0].protocolMappers, ...template.clients[0].protocolMappers);
  await assert.rejects(s.run(), /Conflicting/);
  s.setup = undefined;
  s.intercept = (_, p) => p === 'authentication/unregistered-required-actions' && Response.json([]);
  await assert.rejects(s.run(), /CONFIGURE_TOTP.*unavailable/);
  assert.deepEqual(s.writes(), []);
});

test('changing the import changes the plan and execution settings without editing the script', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'saml-flow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'deploy/keycloak'), { recursive: true });
  mkdirSync(join(dir, 'scripts'));
  const file = join(dir, 'scripts/apply-saml-flow.mjs');
  copyFileSync('scripts/apply-saml-flow.mjs', file);
  for (const helper of ['saml-profile.mjs', 'saml-mappers.mjs']) {
    copyFileSync(join('scripts', helper), join(dir, 'scripts', helper));
  }
  const changed = structuredClone(template);
  changed.requiredActions = [{ alias: 'CONFIGURE_TOTP', enabled: true, defaultAction: true }];
  changed.otpPolicyPeriod = 60;
  changed.clients[0].protocolMappers[0].name = 'Test AMR';
  changed.authenticatorConfig.find((c) => c.alias === 'SSO admin OTP evidence').config[
    'default.reference.maxAge'
  ] = '1200';
  changed.authenticationFlows.find((f) => f.alias === root).authenticationExecutions[0].priority =
    5;
  writeFileSync(join(dir, 'deploy/keycloak/lms-realm.json'), JSON.stringify(changed));
  const s = fake((await import(pathToFileURL(file))).applySamlFlow);
  s.setup = undefined;
  await s.run();
  assert.equal(s.setup.defaultAction, true);
  assert.equal(s.realm.otpPolicyPeriod, 60);
  assert.equal(s.mappers[0].name, 'Test AMR');
  assert.equal(s.steps[0].priority, 5);
  assert.equal(
    s.configs[s.steps[3].authenticationConfig].config['default.reference.maxAge'],
    '1200',
  );
});
