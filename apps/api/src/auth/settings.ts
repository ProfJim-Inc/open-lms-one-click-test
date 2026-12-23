import { isRealInstall, oidcDiscoveryUrl, validateIssuer, webAddress } from '../config.js';

type Env = Record<string, string | undefined>;

/**
 * Whether admins need a one-time code. On for a real install: only `false` turns it off, so a
 * typing mistake never takes the code away.
 */
export function adminMfaRequired(env: Env): boolean {
  const { REQUIRE_ADMIN_MFA: flag } = env;
  return flag ? flag !== 'false' : isRealInstall(env);
}

/** One line at start, so an install without the code shows in the log, and why. */
export function adminMfaLine(env: Env): string {
  if (adminMfaRequired(env)) {
    return 'Admins and auditors are asked for a one-time code.';
  }
  const why = env.REQUIRE_ADMIN_MFA ? 'REQUIRE_ADMIN_MFA is false' : `NODE_ENV is ${env.NODE_ENV}`;
  return `Admins and auditors are not asked for a one-time code, because ${why}.`;
}

export interface VerifierSettings {
  assistant?: boolean;
  /** The issuer tokens carry: the address people's browsers use to sign in. */
  issuer: string;
  /** Where this server fetches the signing keys, which can be a private address. */
  jwksUrl: URL;
  /** The client, or API audience, that tokens must be for. */
  audience: string;
}

interface Settings {
  issuer?: string;
  audience: string;
  jwksUrl?: URL;
}

function readSettings(env: Env): Settings {
  const { OIDC_ISSUER: issuer, OIDC_AUDIENCE: audience, OIDC_JWKS_URL: keys } = env;
  const hasIssuer = issuer || oidcDiscoveryUrl(env);
  if (!hasIssuer || !audience?.trim()) {
    const missing = [
      hasIssuer ? '' : 'OIDC_ISSUER',
      audience?.trim() ? '' : 'OIDC_AUDIENCE',
    ].filter(Boolean);
    throw new Error(`Sign-in is not set up: set ${missing.join(' and ')}`);
  }
  if (issuer) {
    validateIssuer('OIDC_ISSUER', issuer);
  }
  return { issuer, audience, jwksUrl: keys ? webAddress('OIDC_JWKS_URL', keys) : undefined };
}

/** What is wrong with the sign-in settings, when that can be told without the network. */
export function signInProblem(env: Env): string | undefined {
  try {
    readSettings(env);
    return undefined;
  } catch (err) {
    return (err as Error).message;
  }
}

async function discoverKeys(issuer: string, fetchFn: typeof fetch): Promise<URL> {
  const url = oidcDiscoveryUrl({ OIDC_ISSUER: issuer })!;
  const res = await fetchFn(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) {
    throw new Error(`The sign-in discovery document returned ${res.status}`);
  }
  const { jwks_uri: keys } = (await res.json()) as { jwks_uri?: unknown };
  if (typeof keys !== 'string') {
    throw new Error('The sign-in discovery document has no jwks_uri');
  }
  return webAddress('jwks_uri', keys);
}

/**
 * Only the key address may be discovered on first use. The issuer must already be pinned.
 */
export async function loadVerifierSettings(
  env: Env,
  fetchFn: typeof fetch = fetch,
): Promise<VerifierSettings> {
  const { issuer, audience, jwksUrl } = readSettings(env);
  if (!issuer) {
    throw new Error('Sign-in issuer has not been determined at startup');
  }
  return { issuer, audience, jwksUrl: jwksUrl ?? (await discoverKeys(issuer, fetchFn)) };
}
