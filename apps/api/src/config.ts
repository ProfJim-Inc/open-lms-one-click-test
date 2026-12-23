import { BlockList, isIPv4 } from 'node:net';

type Env = Record<string, string | undefined>;

/** Deployed images may leave NODE_ENV unset, so only development and test are not a real install. */
export const isRealInstall = (env: Env): boolean =>
  env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test';

export function s3Endpoint(env: Env = process.env): string | undefined {
  if (env.S3_ENDPOINT) {
    return env.S3_ENDPOINT;
  }
  if (env.S3_HOST) {
    return `http://${env.S3_HOST}:${env.S3_PORT ?? '8333'}`;
  }
  return undefined;
}

// Only these messages are safe to log. A URL, fetch exception or JSON error can hold secrets.
class SignInConfigError extends Error {}

export function discoveryFailureReason(error: unknown): string {
  if (error instanceof SignInConfigError) {
    return error.message;
  }
  if (error instanceof SyntaxError) {
    return 'discovery document is not valid JSON';
  }
  if (error instanceof Error && error.name === 'TimeoutError') {
    return 'discovery request timed out';
  }
  return 'discovery request failed';
}

export function webAddress(name: string, value: string): URL {
  if (!/^https?:\/\/[^/]/i.test(value) || value.includes('\\') || !URL.canParse(value)) {
    throw new SignInConfigError(`${name} is not an http(s) address`);
  }
  const url = new URL(value);
  if (url.username || url.password) {
    throw new SignInConfigError(`${name} must not hold a username or password`);
  }
  return url;
}

export function validateIssuer(name: string, value: string): URL {
  const url = webAddress(name, value);
  if (/[?#\s]/.test(value)) {
    throw new SignInConfigError(`${name} must not contain a query, fragment or whitespace`);
  }
  return url;
}

function loopbackHost(host: string): boolean {
  return host === 'localhost' || host === '[::1]' || (isIPv4(host) && host.startsWith('127.'));
}

const privateIps = new BlockList();
privateIps.addSubnet('127.0.0.0', 8);
privateIps.addSubnet('10.0.0.0', 8);
privateIps.addSubnet('172.16.0.0', 12);
privateIps.addSubnet('192.168.0.0', 16);
privateIps.addAddress('::1', 'ipv6');
privateIps.addSubnet('fc00::', 7, 'ipv6');

// Only local service names and private IP literals opt in. The operator controls private DNS.
function privateHost(host: string): boolean {
  if (host.startsWith('[')) {
    return privateIps.check(host.slice(1, -1), 'ipv6');
  }
  return (
    /^[a-z0-9-]+$/.test(host) ||
    host.endsWith('.internal') ||
    host.endsWith('.svc.cluster.local') ||
    privateIps.check(host)
  );
}

const DISCOVERY_PATH = '/.well-known/openid-configuration';

/** For issuer discovery, trust only the configured private signing-key origin and realm. */
function privateDiscovery(env: Env) {
  if (!env.OIDC_JWKS_URL) {
    return undefined;
  }
  const keys = webAddress('OIDC_JWKS_URL', env.OIDC_JWKS_URL);
  if (!privateHost(keys.hostname)) {
    return undefined;
  }
  const certs = /^(.*\/realms\/[^/]+)\/protocol\/openid-connect\/certs\/?$/;
  const realm =
    certs.exec(keys.pathname)?.[1] ?? `/realms/${encodeURIComponent(env.OIDC_REALM ?? 'lms')}`;
  return { url: keys.origin + realm + DISCOVERY_PATH, realm };
}

export function oidcDiscoveryUrl(env: Env = process.env): string | undefined {
  if (env.OIDC_ISSUER) {
    return env.OIDC_ISSUER.replace(/\/$/, '') + DISCOVERY_PATH;
  }
  return privateDiscovery(env)?.url;
}

function validateDiscoveredIssuer(value: unknown, realm: string): string {
  if (typeof value !== 'string') {
    throw new SignInConfigError('discovery document has no issuer');
  }
  const issuer = validateIssuer('discovered issuer', value);
  if (issuer.protocol !== 'https:' && !loopbackHost(issuer.hostname)) {
    throw new SignInConfigError('discovered issuer must use HTTPS except on loopback');
  }
  // Tokens carry the exact issuer string. URL.pathname alone would hide dot segments.
  const path = value.replace(/^https?:\/\/[^/]+/i, '');
  if (path !== realm) {
    throw new SignInConfigError('discovered issuer does not match the configured realm path');
  }
  return value;
}

/**
 * The issuer of our own Keycloak from the address people reach it at. A platform that hands out
 * that address by itself cannot add the realm to it. An OIDC_ISSUER that is set always wins.
 */
export function issuerSetting(env: Env): string | undefined {
  const { OIDC_ISSUER, OIDC_REALM, KEYCLOAK_PUBLIC_URL } = env;
  const base = KEYCLOAK_PUBLIC_URL?.trim().replace(/\/+$/, '');
  return (
    OIDC_ISSUER || (base ? `${base}/realms/${encodeURIComponent(OIDC_REALM || 'lms')}` : undefined)
  );
}

/**
 * The web app's address. A platform that hands out one by itself sets LMS_WEB_DEFAULT_URL, so it
 * never overwrites the LMS_WEB_URL an operator chose for their own domain.
 */
export function webUrlSetting(env: Env): string | undefined {
  return env.LMS_WEB_URL?.trim() || env.LMS_WEB_DEFAULT_URL?.trim() || undefined;
}

/** Called only during startup. The discovery document cannot change the signing key address. */
export async function discoverIssuer(
  env: Env = process.env,
  fetchFn: typeof fetch = fetch,
): Promise<string | undefined> {
  if (env.OIDC_ISSUER) {
    return env.OIDC_ISSUER;
  }
  const target = privateDiscovery(env);
  if (!target) {
    return undefined;
  }
  const res = await fetchFn(target.url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!res.ok) {
    throw new SignInConfigError(`discovery returned ${res.status}`);
  }
  const body = (await res.json()) as { issuer?: unknown } | null;
  return validateDiscoveredIssuer(body?.issuer, target.realm);
}

/** Extra Postgres schemas to create before migrating, e.g. DB_EXTRA_SCHEMAS=keycloak. */
export function extraSchemas(env: Env = process.env): string[] {
  const names = (env.DB_EXTRA_SCHEMAS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const name of names) {
    if (!/^[a-z_][a-z0-9_]{0,62}$/.test(name)) {
      throw new Error(`DB_EXTRA_SCHEMAS has an invalid schema name: ${name}`);
    }
  }
  return names;
}

/**
 * DB_ONE_SCHEMA=true keeps everything in `public`, for a database that allows no other schema.
 * Set it before the first start: the record of applied migrations is kept there too.
 */
export function onlyPublicSchema(env: Env = process.env): boolean {
  return env.DB_ONE_SCHEMA === 'true';
}
