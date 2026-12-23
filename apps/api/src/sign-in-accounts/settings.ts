import { validateIssuer } from '../config.js';

type Env = Readonly<Record<string, string | undefined>>;

/** Where the sign-in server's accounts are managed, and the service client the API does it as. */
export interface AccountSettings {
  /** Without a slash at its end. May be an address only the API can reach. */
  baseUrl: string;
  realm: string;
  clientId: string;
  clientSecret: string;
  /** The realm role that makes the sign-in server ask for a one-time code. */
  adminRole: string;
}

/** `missing` names settings and never holds a value. Empty when none was given at all. */
export type AccountsRead =
  { on: true; settings: AccountSettings } | { on: false; missing: readonly string[] };

const URL_SETTING = 'SIGN_IN_ACCOUNTS_URL';
const CLIENT_ID = 'SIGN_IN_ACCOUNTS_CLIENT_ID';
const CLIENT_SECRET = 'SIGN_IN_ACCOUNTS_CLIENT_SECRET';
const REALM = 'SIGN_IN_ACCOUNTS_REALM';
const ADMIN_ROLE = 'SIGN_IN_ACCOUNTS_ADMIN_ROLE';
const USUAL_ADMIN_ROLE = 'lms-admin';
const OWN = [URL_SETTING, CLIENT_ID, CLIENT_SECRET, REALM, ADMIN_ROLE] as const;
const REALM_IN_PATH = /\/realms\/([^/?#]+)/;

const given = (env: Env, name: string): string | undefined => env[name]?.trim() || undefined;

function realmIn(address: string | undefined): string | undefined {
  const found = REALM_IN_PATH.exec(address ?? '')?.[1];
  try {
    return found === undefined ? undefined : decodeURIComponent(found);
  } catch {
    return undefined;
  }
}

/** Its own setting, or the realm the API already checks sign-ins against. */
const realmOf = (env: Env): string | undefined =>
  given(env, REALM) ??
  realmIn(given(env, 'OIDC_ISSUER')) ??
  realmIn(given(env, 'OIDC_JWKS_URL')) ??
  given(env, 'OIDC_REALM');

function baseUrlOf(value: string): string {
  const url = validateIssuer(URL_SETTING, value);
  return url.origin + url.pathname.replace(/\/+$/, '');
}

/**
 * The settings for making sign-in accounts, on only when every one is known. With none given the
 * install makes no accounts, which is how one with its own organisation's sign-in runs. An
 * address of the wrong shape throws, naming the setting and never its value.
 */
export function accountSettings(env: Env): AccountsRead {
  if (!OWN.some((name) => given(env, name))) {
    return { on: false, missing: [] };
  }
  const baseUrl = given(env, URL_SETTING);
  const clientId = given(env, CLIENT_ID);
  // Not trimmed: a space may be part of it.
  const clientSecret = given(env, CLIENT_SECRET) && env[CLIENT_SECRET];
  const realm = realmOf(env);
  if (!baseUrl || !clientId || !clientSecret || !realm) {
    const known = { [URL_SETTING]: baseUrl, [CLIENT_ID]: clientId, [CLIENT_SECRET]: clientSecret };
    const missing = [...Object.entries(known), [REALM, realm] as const]
      .filter(([, value]) => !value)
      .map(([name]) => name as string);
    return { on: false, missing };
  }
  const adminRole = given(env, ADMIN_ROLE) ?? USUAL_ADMIN_ROLE;
  return {
    on: true,
    settings: { baseUrl: baseUrlOf(baseUrl), realm, clientId, clientSecret, adminRole },
  };
}
