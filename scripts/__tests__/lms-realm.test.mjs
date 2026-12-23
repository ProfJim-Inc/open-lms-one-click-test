import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const realm = JSON.parse(readFileSync('deploy/keycloak/lms-realm.json', 'utf8'));

test('the lms realm has a public PKCE web client and no self sign-up', () => {
  assert.equal(realm.realm, 'lms');
  assert.equal(realm.registrationAllowed, false);
  const web = realm.clients.find((c) => c.clientId === 'lms-web');
  assert.equal(web.publicClient, true);
  assert.equal(web.directAccessGrantsEnabled, false);
  assert.equal(web.attributes['pkce.code.challenge.method'], 'S256');
  assert.ok(web.redirectUris.every((u) => !u.startsWith('*')));
});

test('the lms-admin role exists', () => {
  assert.ok(realm.roles.realm.some((r) => r.name === 'lms-admin'));
});

test('the sign-in image on Render runs the client updater', () => {
  const auth = readFileSync('render.yaml', 'utf8')
    .split(/^  - type: /m)
    .find((service) => /^    name: auth$/m.test(service));
  assert.ok(auth, 'Render needs an auth service');
  assert.match(auth, /dockerfilePath: \.\/deploy\/docker\/keycloak\.Dockerfile/);
  const image = readFileSync('deploy/docker/keycloak.Dockerfile', 'utf8');
  assert.match(image, /COPY .*keycloak-start\.sh .*\/opt\/keycloak\/bin\/$/m);
  assert.match(image, /ENTRYPOINT \["\/opt\/keycloak\/bin\/keycloak-start\.sh"\]/);
  const start = readFileSync('deploy/docker/keycloak-start.sh', 'utf8');
  assert.match(start, /kcadm\.sh/);
  assert.match(start, /clientId=lms-web/);
  assert.match(start, /update "clients\//);
});

test('the first realm import uses LMS_WEB_URL for sign-in and logout', () => {
  const web = realm.clients.find((client) => client.clientId === 'lms-web');
  const origin = '${LMS_WEB_URL:http://localhost:3000}';
  assert.deepEqual(web.webOrigins, [origin]);
  assert.deepEqual(web.redirectUris, [`${origin}/*`]);
  assert.equal(web.attributes['post.logout.redirect.uris'], `${origin}/*`);
});

// Keycloak's last page and its error pages link to it. A guess such as localhost would be a dead end.
test('Keycloak links back to the web app only when the first import knows its address', () => {
  const web = realm.clients.find((client) => client.clientId === 'lms-web');
  assert.equal(web.baseUrl, '${LMS_WEB_URL:}');
});

test('the lms realm limits sign-in to a school day, even with Remember Me', () => {
  assert.equal(realm.ssoSessionIdleTimeout, 30 * 60);
  assert.equal(realm.ssoSessionMaxLifespan, 10 * 60 * 60);
  assert.equal(realm.ssoSessionIdleTimeoutRememberMe, 30 * 60);
  assert.equal(realm.ssoSessionMaxLifespanRememberMe, 10 * 60 * 60);
  assert.equal(realm.accessTokenLifespan, 5 * 60);
  assert.ok(!realm.rememberMe);
});

test('offline sessions expire after 30 minutes idle or 10 hours even with refreshes', () => {
  assert.equal(realm.offlineSessionIdleTimeout, 30 * 60);
  assert.equal(realm.offlineSessionMaxLifespanEnabled, true);
  assert.equal(realm.offlineSessionMaxLifespan, realm.ssoSessionMaxLifespan);
});

test('lms-web retains its OIDC scopes without inheriting offline_access', () => {
  const web = realm.clients.find((c) => c.clientId === 'lms-web');
  // Keycloak replaces both lists if either is present. Keep the standard claim mappers.
  assert.deepEqual(web.defaultClientScopes?.toSorted(), [
    'acr',
    'basic',
    'email',
    'profile',
    'roles',
    'web-origins',
  ]);
  assert.deepEqual(web.optionalClientScopes?.toSorted(), [
    'address',
    'microprofile-jwt',
    'organization',
    'phone',
  ]);
});

test('the lms realm records admin events with change details', () => {
  assert.equal(realm.adminEventsEnabled, true);
  assert.equal(realm.adminEventsDetailsEnabled, true);
});

const flow = (alias) => realm.authenticationFlows.find((f) => f.alias === alias);
const config = (step) =>
  realm.authenticatorConfig.find((c) => c.alias === step.authenticatorConfig).config;

test('the bound browser flow requires OTP for lms-admin, including first sign-in', () => {
  assert.equal(realm.browserFlow, 'LMS browser');
  const browser = flow(realm.browserFlow);
  assert.equal(browser.topLevel, true);
  const [identify, challenge] = browser.authenticationExecutions;
  assert.equal(identify.authenticatorFlow, true);
  assert.equal(identify.requirement, 'REQUIRED');
  assert.ok(identify.priority < challenge.priority);
  assert.equal(challenge.authenticatorFlow, true);
  assert.equal(challenge.requirement, 'CONDITIONAL');
  const steps = flow(challenge.flowAlias).authenticationExecutions;
  // A "user configured" condition here would let unenrolled admins skip setup.
  assert.deepEqual(
    steps.map((s) => s.authenticator),
    ['conditional-user-role', 'auth-otp-form'],
  );
  assert.ok(steps.every((s) => s.requirement === 'REQUIRED'));
  assert.deepEqual(config(steps[0]), { condUserRole: 'lms-admin', negate: 'false' });
  assert.equal(config(steps[1])['default.reference.value'], 'otp');
  assert.ok(Number(config(steps[1])['default.reference.maxAge']) > 0);
  // Keycloak supplies Configure OTP enabled and non-default when omitted.
  const setup = realm.requiredActions?.find((a) => a.alias === 'CONFIGURE_TOTP');
  assert.notEqual(setup?.enabled, false);
  assert.notEqual(setup?.defaultAction, true);
});

test('password sign-in still checks voluntary OTP without enrolling learners', () => {
  const [identify] = flow(realm.browserFlow).authenticationExecutions;
  const forms = flow(identify.flowAlias).authenticationExecutions.find((s) => s.authenticatorFlow);
  const [password, challenge] = flow(forms.flowAlias).authenticationExecutions;
  assert.equal(password.authenticator, 'auth-username-password-form');
  assert.equal(password.requirement, 'REQUIRED');
  assert.equal(challenge.requirement, 'CONDITIONAL');
  const steps = flow(challenge.flowAlias).authenticationExecutions;
  assert.deepEqual(
    steps.map((s) => s.authenticator),
    ['conditional-user-role', 'conditional-user-configured', 'auth-otp-form'],
  );
  assert.ok(steps.every((s) => s.requirement === 'REQUIRED'));
  assert.deepEqual(config(steps[0]), { condUserRole: 'lms-admin', negate: 'true' });
});

test('after SSO only admins and enrolled users must complete OTP', () => {
  const broker = flow('LMS after SSO');
  assert.equal(broker.topLevel, true);
  assert.equal(broker.providerId, 'basic-flow');
  const [allow, admin, voluntary] = broker.authenticationExecutions;
  assert.equal(broker.authenticationExecutions.length, 3);
  // With no required execution, skipping both conditional branches would fail the flow.
  assert.equal(allow.authenticator, 'allow-access-authenticator');
  assert.equal(allow.requirement, 'REQUIRED');
  assert.equal(allow.authenticatorConfig, undefined);
  for (const branch of [admin, voluntary]) {
    assert.equal(branch.authenticatorFlow, true);
    assert.equal(branch.requirement, 'CONDITIONAL');
    const steps = flow(branch.flowAlias).authenticationExecutions;
    assert.deepEqual(
      steps.map((s) => s.authenticator),
      branch === admin
        ? ['conditional-user-role', 'auth-otp-form']
        : ['conditional-user-role', 'conditional-user-configured', 'auth-otp-form'],
    );
    assert.ok(steps.every((s) => s.requirement === 'REQUIRED'));
    assert.deepEqual(config(steps[0]), {
      condUserRole: 'lms-admin',
      negate: branch === admin ? 'false' : 'true',
    });
    // Without lms-admin a code is no admin proof: the school could have enrolled the device.
    if (branch === voluntary) assert.equal(steps.at(-1).authenticatorConfig, undefined);
    else
      assert.deepEqual(config(steps.at(-1)), {
        'default.reference.value': 'otp',
        'default.reference.maxAge': '36000',
      });
  }
});

test('lms-web access tokens report completed authentication methods', () => {
  const web = realm.clients.find((c) => c.clientId === 'lms-web');
  const amr = web.protocolMappers.find((m) => m.protocolMapper === 'oidc-amr-mapper');
  assert.equal(amr.protocol, 'openid-connect');
  assert.equal(amr.config['access.token.claim'], 'true');
});

test('authenticator apps use six-digit SHA1 TOTP codes every 30 seconds', () => {
  assert.equal(realm.otpPolicyType, 'totp');
  assert.equal(realm.otpPolicyAlgorithm, 'HmacSHA1');
  assert.equal(realm.otpPolicyDigits, 6);
  assert.equal(realm.otpPolicyPeriod, 30);
  // Without it Keycloak imports 0, and refuses a code that changes while the person types it.
  assert.equal(realm.otpPolicyLookAheadWindow, 1);
});

test('lms-web access tokens include full group paths in the groups claim', () => {
  const web = realm.clients.find((c) => c.clientId === 'lms-web');
  const groups = web.protocolMappers?.find((m) => m.config['claim.name'] === 'groups');
  assert.ok(groups, 'missing groups claim on lms-web');
  assert.equal(groups.protocol, 'openid-connect');
  assert.equal(groups.protocolMapper, 'oidc-group-membership-mapper');
  assert.equal(groups.config['access.token.claim'], 'true');
  assert.equal(groups.config['id.token.claim'], 'false');
  assert.equal(groups.config['userinfo.token.claim'], 'false');
  assert.equal(groups.config['introspection.token.claim'], 'false');
  assert.equal(groups.config['full.path'], 'true');
});

test('the realm maps only the broker session to an access-token SAML claim', () => {
  const web = realm.clients.find((c) => c.clientId === 'lms-web');
  const saml = web.protocolMappers.filter((m) => m.config['claim.name']?.startsWith('saml_'));
  assert.equal(saml.length, 1);
  const [{ protocolMapper, config }] = saml;
  assert.equal(protocolMapper, 'oidc-usersessionmodel-note-mapper');
  assert.equal(config['user.session.note'], 'identity_provider');
  assert.equal(config['claim.name'], 'saml_idp');
  assert.equal(config['jsonType.label'], 'String');
  assert.equal(config['access.token.claim'], 'true');
  for (const token of ['id', 'userinfo', 'introspection']) {
    assert.equal(config[token + '.token.claim'], 'false');
  }
});

test('the sign-in page uses our theme, and both Keycloak setups carry it', () => {
  const theme = `deploy/keycloak/themes/${realm.loginTheme}/login`;
  const properties = readFileSync(`${theme}/theme.properties`, 'utf8');
  assert.match(properties, /^parent=keycloak\.v2$/m);
  const css = readFileSync(`${theme}/resources/css/open-lms.css`, 'utf8');
  for (const [, file] of css.matchAll(/url\('\.\.\/([^']+)'\)/g))
    assert.ok(readFileSync(`${theme}/resources/${file}`).length > 0, file);
  assert.match(
    readFileSync('deploy/docker/keycloak.Dockerfile', 'utf8'),
    /^COPY deploy\/keycloak\/themes \/opt\/keycloak\/themes$/m,
  );
  assert.match(
    readFileSync('deploy/compose/docker-compose.yml', 'utf8'),
    /\.\.\/keycloak\/themes\/open-lms:\/opt\/keycloak\/themes\/open-lms:ro/,
  );
});

test('the sign-in theme takes its colors from the Maker tokens', () => {
  const tokens = JSON.parse(
    readFileSync('packages/maker-ui/src/theme/tokens/maker-tokens.json', 'utf8'),
  );
  const css = readFileSync(
    `deploy/keycloak/themes/${realm.loginTheme}/login/resources/css/open-lms.css`,
    'utf8',
  );
  const { surface, text, border } = tokens;
  for (const color of [surface.page, surface.action, text.primary, border.input, border.danger])
    assert.ok(css.includes(color.toLowerCase()), color);
});
