import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { parseEnv } from 'node:util';

// Reuse the YAML parser from the web app's deployment test.
const { parse } = createRequire(new URL('../../apps/web/package.json', import.meta.url))('yaml');
const read = (file) => readFileSync(`deploy/one-click/${file}`, 'utf8');
const compose = parse(read('docker-compose.yml')).services;
const railway = Object.fromEntries(
  [...read('railway.md').matchAll(/^### (\w+)\n\n```dotenv\n([^`]+)```/gm)].map(
    ([, name, block]) => [name, parseEnv(block)],
  ),
);
const { captainVersion, services, caproverOneClickApp } = parse(read('caprover.yml'));
const capName = (name) => `$$cap_appname-${name}`;
const capEnv = (name) => services[capName(name)].environment ?? {};
const railName = (name) => ({ db: 'Postgres', cache: 'Redis' })[name] ?? name;

// Coolify's domain markers have no meaning on CapRover or Railway.
const omitted = {
  auth: ['SERVICE_URL_AUTH_8080'],
  web: ['SERVICE_URL_WEB_3000'],
};
const mail = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_SECURE', 'MAIL_FROM'];
const optional = [...mail, 'CONTEXT_INSTALL_MODE'];
// What the API accepts as an install key: 32 bytes in base64.
const INSTALL_KEY = /^[A-Za-z0-9+/]{43}=$/;

test('both trials cover the Compose settings on each of the six services', () => {
  const names = Object.keys(compose);
  assert.deepEqual(Object.keys(railway).sort(), names.map(railName).sort());
  assert.deepEqual(Object.keys(services).sort(), names.map(capName).sort());
  for (const [name, { environment = {} }] of Object.entries(compose)) {
    const keys = Array.isArray(environment)
      ? environment.map((entry) => entry.split('=')[0])
      : Object.keys(environment);
    const expected = keys.filter((key) => !omitted[name]?.includes(key));
    assert.deepEqual(Object.keys(capEnv(name)).sort(), expected.sort(), name);
    // Empty variables would prompt for input on Railway. Add these after deployment.
    const railKeys = expected.filter((key) => !optional.includes(key));
    // Railway uses PORT for probes. Keep new Postgres data below the volume root.
    railKeys.push('PORT');
    if (name === 'db') railKeys.push('PGDATA');
    // Railway gives the API a free domain, which packages can play from.
    if (name === 'api') railKeys.push('SCORM_CONTENT_ORIGIN');
    assert.deepEqual(Object.keys(railway[railName(name)]).sort(), railKeys.sort(), name);
  }
});

test('mail is optional on both the API and Keycloak in the one-click files', () => {
  for (const key of mail) {
    const value = `\${${key}:-}`;
    assert.equal(compose.api.environment[key], value, key);
    assert.ok(compose.auth.environment.includes(`${key}=${value}`), key);
    assert.equal(capEnv('api')[key], '', key);
    assert.equal(capEnv('auth')[key], '', key);
  }
});

test('the one-time code setting reaches both the API and Keycloak, and is on by default', () => {
  const key = 'REQUIRE_ADMIN_MFA';
  assert.equal(compose.api.environment[key], `\${${key}:-true}`);
  assert.ok(compose.auth.environment.includes(`${key}=\${${key}:-true}`));
  assert.equal(capEnv('api')[key], 'true');
  assert.equal(capEnv('auth')[key], 'true');
  assert.equal(railway.api[key], 'true');
  assert.equal(railway.auth[key], `\${{api.${key}}}`);
});

test('Railway asks only for the API admin email and resolves every reference', () => {
  const asked = [];
  for (const [name, env] of Object.entries(railway)) {
    for (const [key, value] of Object.entries(env)) {
      if (!value) asked.push(`${name}.${key}`);
      for (const [, ref] of value.matchAll(/\$\{\{([^}]+)\}\}/g)) {
        if (ref.startsWith('secret(')) continue;
        const [service, variable] = ref.includes('.') ? ref.split('.') : [name, ref];
        assert.ok(Object.hasOwn(railway, service), ref);
        if (variable === 'RAILWAY_PUBLIC_DOMAIN') {
          assert.ok(['api', 'auth', 'web'].includes(service), ref);
        } else {
          // RAILWAY_PRIVATE_DOMAIN can be empty at the first deploy, so it is refused here too.
          assert.ok(Object.hasOwn(railway[service], variable), ref);
        }
      }
    }
  }
  assert.deepEqual(asked, ['api.BOOTSTRAP_ADMIN_EMAIL']);
  const { Postgres, files, api, auth } = railway;
  assert.equal(auth.BOOTSTRAP_ADMIN_EMAIL, '${{api.BOOTSTRAP_ADMIN_EMAIL}}');
  for (const secret of [
    Postgres.POSTGRES_PASSWORD,
    files.S3_SECRET_ACCESS_KEY,
    auth.KC_BOOTSTRAP_ADMIN_PASSWORD,
    auth.FIRST_ADMIN_PASSWORD,
    auth.SIGN_IN_ACCOUNTS_CLIENT_SECRET,
  ]) {
    assert.equal(secret, '${{secret(32)}}');
  }
  assert.equal(api.S3_SECRET_ACCESS_KEY, '${{files.S3_SECRET_ACCESS_KEY}}');
  assert.equal(api.SIGN_IN_ACCOUNTS_CLIENT_SECRET, '${{auth.SIGN_IN_ACCOUNTS_CLIENT_SECRET}}');
  assert.ok(api.DATABASE_URL.includes(':${{Postgres.POSTGRES_PASSWORD}}@'));
});

test('CapRover asks only for the email and reuses the generated credentials', () => {
  const { variables } = caproverOneClickApp;
  const email = '$$cap_bootstrap_admin_email';
  assert.deepEqual(
    variables.filter((v) => !v.defaultValue).map((v) => v.id),
    [email],
  );
  assert.ok(variables.find((v) => v.id === email).validRegex);
  const api = capEnv('api');
  const auth = capEnv('auth');
  assert.equal(api.BOOTSTRAP_ADMIN_EMAIL, email);
  assert.equal(auth.BOOTSTRAP_ADMIN_EMAIL, email);
  const generated = [
    capEnv('db').POSTGRES_PASSWORD,
    capEnv('files').S3_SECRET_ACCESS_KEY,
    auth.KC_BOOTSTRAP_ADMIN_PASSWORD,
    auth.FIRST_ADMIN_PASSWORD,
    auth.SIGN_IN_ACCOUNTS_CLIENT_SECRET,
  ];
  assert.equal(new Set(generated).size, 5);
  assert.equal(variables.length, generated.length + 2);
  for (const id of generated) {
    assert.equal(variables.find((v) => v.id === id)?.defaultValue, '$$cap_gen_random_hex(32)');
  }
  assert.ok(api.DATABASE_URL.includes(`:${capEnv('db').POSTGRES_PASSWORD}@`));
  assert.equal(api.S3_SECRET_ACCESS_KEY, capEnv('files').S3_SECRET_ACCESS_KEY);
  assert.equal(api.SIGN_IN_ACCOUNTS_CLIENT_SECRET, auth.SIGN_IN_ACCOUNTS_CLIENT_SECRET);
});

test('Railway and CapRover make an install key that the API accepts', () => {
  const [, length, alphabet] = /^\$\{\{secret\((\d+), "([^"]+)"\)\}\}=$/.exec(
    railway.api.CONNECTOR_SECRETS_KEY,
  );
  assert.equal(new Set(alphabet).size, 64);
  for (const character of alphabet)
    assert.match(`${character.repeat(Number(length))}=`, INSTALL_KEY);

  const key = caproverOneClickApp.variables.find(
    (v) => v.id === capEnv('api').CONNECTOR_SECRETS_KEY,
  );
  const made = key.defaultValue.replace(/\$\$cap_gen_random_hex\((\d+)\)/, (_, n) => 'f'.repeat(n));
  assert.match(made, INSTALL_KEY);
});

test('CapRover references existing apps, restarts them and exposes only web and auth', () => {
  assert.equal(captainVersion, 4);
  const { variables, instructions } = caproverOneClickApp;
  const ids = ['$$cap_appname', '$$cap_root_domain', ...variables.map((v) => v.id)];
  const config = JSON.stringify({ services, instructions });
  for (const ref of config.match(/\$\$cap_appname-[\w-]+/g))
    assert.ok(Object.hasOwn(services, ref), ref);
  for (const id of config.match(/\$\$cap_\w+/g)) assert.ok(ids.includes(id), id);
  const ports = { web: 3000, auth: 8080 };
  for (const [name, { image, volumes }] of Object.entries(compose)) {
    const service = services[capName(name)];
    assert.equal(service.image, image.replace(/\$\{\w+:-([^}]+)\}/g, '$1'));
    assert.deepEqual(
      service.volumes,
      volumes?.map((v) => capName(v)),
    );
    assert.equal(service.restart, 'always');
    assert.equal(service.ports, undefined);
    if (ports[name]) assert.equal(Number(service.caproverExtra.containerHttpPort), ports[name]);
    else assert.equal(service.caproverExtra.notExposeAsWebApp, true);
  }
});

for (const [platform, env, host, origin] of [
  [
    'Railway',
    (name) => railway[name],
    (name) => `${railName(name).toLowerCase()}.railway.internal`,
    (name) => `https://\${{${name}.RAILWAY_PUBLIC_DOMAIN}}`,
  ],
  [
    'CapRover',
    capEnv,
    (name) => `srv-captain--${capName(name)}`,
    (name) => `https://${capName(name)}.$$cap_root_domain`,
  ],
]) {
  test(`${platform} uses HTTPS in the browser and private ports between services`, () => {
    const api = env('api');
    const auth = env('auth');
    const web = env('web');
    const login = origin('auth');
    const site = origin('web');
    const own = platform === 'Railway' ? 'https://${{RAILWAY_PUBLIC_DOMAIN}}' : undefined;
    assert.equal(api.KEYCLOAK_PUBLIC_URL, login);
    assert.equal(web.KEYCLOAK_PUBLIC_URL, login);
    assert.equal(api.LMS_WEB_URL, site);
    assert.equal(auth.LMS_WEB_URL, site);
    assert.equal(auth.KC_HOSTNAME, own ?? login);
    assert.equal(web.LMS_WEB_URL, own ?? site);
    assert.equal(api.DATABASE_URL, auth.DATABASE_URL);
    assert.ok(api.DATABASE_URL.endsWith(`@${host('db')}:5432/lms`));
    assert.equal(api.REDIS_URL, `redis://${host('cache')}:6379`);
    assert.equal(api.S3_ENDPOINT, `http://${host('files')}:8333`);
    assert.equal(auth.KC_WAIT_FOR, `${host('api')}:4000`);
    assert.equal(web.API_BASE_URL, `http://${host('api')}:4000`);
    assert.equal(api.SIGN_IN_ACCOUNTS_CLIENT_ID, auth.SIGN_IN_ACCOUNTS_CLIENT_ID);
    assert.equal(api.SIGN_IN_ACCOUNTS_URL, `http://${host('auth')}:8080`);
    assert.equal(web.OIDC_INTERNAL_ISSUER, `${api.SIGN_IN_ACCOUNTS_URL}/realms/lms`);
    assert.equal(api.OIDC_JWKS_URL, `${web.OIDC_INTERNAL_ISSUER}/protocol/openid-connect/certs`);
  });
}
