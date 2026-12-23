import { parseArgs } from 'node:util';
import process from 'node:process';
import { URL, pathToFileURL } from 'node:url';

const PROTOCOL = 'openid-connect';
const SCOPE = 'mcp:read';
// The API links a first sign-in to the invited person by the verified email in the token.
const DEFAULT_SCOPES = ['basic', 'email', SCOPE];
// Keycloak refuses a whole sign-in when one requested scope is not assigned to the client.
// Claude adds offline_access and ChatGPT asks for the realm's OIDC scopes.
const OPTIONAL_SCOPES = ['offline_access', 'profile'];
// The name is what the learner reads on the consent screen.
const assistants = new Map([
  ['lms-claude', { name: 'Claude', callback: /^https:\/\/claude\.ai\/api\/mcp\/auth_callback$/ }],
  [
    'lms-chatgpt',
    {
      name: 'ChatGPT',
      callback: /^https:\/\/chatgpt\.com\/connector(?:_platform_oauth_redirect|\/oauth\/[\w-]+)$/,
    },
  ],
]);

function clientDefinition({ client, redirect }) {
  const assistant = assistants.get(client);
  if (!redirect || !assistant?.callback.test(redirect)) {
    throw new Error('Provide an exact HTTPS callback for the selected assistant');
  }
  return {
    clientId: client,
    name: assistant.name,
    protocol: PROTOCOL,
    enabled: true,
    publicClient: true,
    consentRequired: true,
    standardFlowEnabled: true,
    implicitFlowEnabled: false,
    directAccessGrantsEnabled: false,
    serviceAccountsEnabled: false,
    fullScopeAllowed: false,
    redirectUris: [redirect],
    webOrigins: [],
    defaultClientScopes: DEFAULT_SCOPES,
    optionalClientScopes: OPTIONAL_SCOPES,
    attributes: { 'pkce.code.challenge.method': 'S256' },
  };
}

function scopeDefinition(resource) {
  if (
    !resource ||
    !URL.canParse(resource) ||
    !resource.startsWith('https://') ||
    resource !== new URL(resource).origin + '/mcp'
  ) {
    throw new Error('Set MCP_RESOURCE_URL to the public HTTPS endpoint ending in /mcp');
  }
  return {
    name: SCOPE,
    protocol: PROTOCOL,
    attributes: {
      'include.in.token.scope': 'true',
      'display.on.consent.screen': 'true',
      'consent.screen.text': 'Read my LMS account, skills, courses and progress',
    },
    protocolMappers: [
      {
        name: 'Assistant resource',
        protocol: PROTOCOL,
        protocolMapper: 'oidc-audience-mapper',
        config: {
          'included.custom.audience': resource,
          'access.token.claim': 'true',
          'id.token.claim': 'false',
        },
      },
    ],
  };
}

// HTTP only reaches a Keycloak on this machine, as in the CI check; the API allows the same.
function secure(url) {
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  return url.protocol === 'https:' || (url.protocol === 'http:' && loopback);
}

function adminApi({ OIDC_ISSUER: issuer, KEYCLOAK_ADMIN_TOKEN: token }, send) {
  if (!token || !issuer || !URL.canParse(issuer)) {
    throw new Error('Set OIDC_ISSUER and KEYCLOAK_ADMIN_TOKEN');
  }
  const url = new URL(issuer);
  if (
    !secure(url) ||
    issuer !== url.origin + url.pathname ||
    !url.pathname.match(/\/realms\/[\w.-]+$/)
  ) {
    throw new Error('Use the exact HTTPS realm issuer');
  }
  const base = issuer.replace(/\/realms\/([\w.-]+)$/, '/admin/realms/$1');
  return async (path, body) => {
    const response = await send(base + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      throw new Error('Keycloak registration failed (' + response.status + ')');
    }
    return body ? undefined : response.json();
  };
}

// Keycloak adds IDs and defaults. Compare the required fields and every configured list.
function matches(actual, expected) {
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      expected.every((v) => actual.some((a) => matches(a, v)))
    );
  }
  if (expected && typeof expected === 'object') {
    return Object.entries(expected).every(([k, v]) => matches(actual?.[k], v));
  }
  return actual === expected;
}

async function ensure(api, path, expected, key, query = '') {
  const read = async () => (await api(path + query)).find((row) => row[key] === expected[key]);
  const existing = await read();
  if (!existing) {
    await api(path, expected);
  }
  if (!matches(existing ?? (await read()), expected)) {
    throw new Error('Keycloak ' + key + ' configuration differs. Review it before enabling MCP.');
  }
}

export async function registerClient(env, options, send = globalThis.fetch) {
  const client = clientDefinition(options);
  const scope = scopeDefinition(env.MCP_RESOURCE_URL);
  const api = adminApi(env, send);
  await ensure(api, '/client-scopes', scope, 'name');
  await ensure(api, '/clients', client, 'clientId', '?clientId=' + client.clientId);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: { client: { type: 'string' }, redirect: { type: 'string' } },
  });
  try {
    await registerClient(process.env, values);
  } catch {
    process.stderr.write(
      'Registration failed. Check the realm, scope, client, exact callback and admin access.\n',
    );
    process.exitCode = 1;
  }
}
