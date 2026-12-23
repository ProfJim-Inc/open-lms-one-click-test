import 'server-only';
import { authorizationUrl, randomToken } from './oidc';
import { signInSettings, type SignInSettings } from './settings';

/** A company, school or Google sign-in that people can choose. */
export interface SignInProvider {
  /** Its short name in Keycloak, as group mappings spell it: `saml:<alias>:<group>`. */
  alias: string;
  /** What its button says; null when people never see one, because they go straight there. */
  label: string | null;
}

/**
 * What the sign-in page offers. `unknown`: it did not answer, or it is a page of the install's
 * own that this cannot read.
 */
export type SignInWays =
  | {
      kind: 'known';
      password: boolean;
      /** Keycloak emails a code to the address typed here. The password is asked only on request. */
      emailCode?: true;
      providers: SignInProvider[];
    }
  | { kind: 'unknown' };

// A settings page waits for this, so it gives up sooner than signing in does.
const TIMEOUT_MS = 4000;
const LINK = /<a\s([^>]*)>([^]*?)<\/a>/g;
const PROVIDER_ADDRESS = /\/broker\/([^/?"]+)\/login\b/;
// The page that emails a code has a button to the password instead (deploy/keycloak/email-code).
const PASSWORD_FIELD = /<(?:input|button)\s[^>]*\bname="(?:password|usePassword)"/;
const EMAIL_CODE = /<form\s[^>]*\bid="lms-email-code"/;
const UNKNOWN: SignInWays = { kind: 'unknown' };

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};
const MAX_CODE_POINT = 0x10ffff;

function character(whole: string, name: string): string {
  if (!name.startsWith('#')) {
    return NAMED[name] ?? whole;
  }
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
  return code <= MAX_CODE_POINT ? String.fromCodePoint(code) : whole;
}

const textOf = (html: string): string =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, character)
    .replace(/\s+/g, ' ')
    .trim();

function aliasIn(address: string): string | null {
  const alias = PROVIDER_ADDRESS.exec(address)?.[1];
  try {
    return alias === undefined ? null : decodeURIComponent(alias);
  } catch {
    return null;
  }
}

/** What a sign-in page offers, read from its password field and its links to other sign-ins. */
export function waysOn(html: string): SignInWays {
  const providers = new Map<string, SignInProvider>();
  for (const [, attributes = '', content = ''] of html.matchAll(LINK)) {
    const alias = aliasIn(attributes);
    if (alias !== null && !providers.has(alias)) {
      providers.set(alias, { alias, label: textOf(content) || alias });
    }
  }
  const password = PASSWORD_FIELD.test(html);
  return password || providers.size > 0
    ? {
        kind: 'known',
        password,
        ...(EMAIL_CODE.test(html) ? { emailCode: true } : {}),
        providers: [...providers.values()],
      }
    : UNKNOWN;
}

async function read(settings: SignInSettings): Promise<SignInWays> {
  const address = authorizationUrl(
    { ...settings, issuer: settings.internalIssuer },
    { state: randomToken(), verifier: randomToken() },
  );
  const response = await fetch(address, {
    cache: 'no-store',
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // An install can send everyone straight to one provider, and then there is no page to read.
  const only = aliasIn(response.headers.get('location') ?? '');
  if (only !== null) {
    return { kind: 'known', password: false, providers: [{ alias: only, label: null }] };
  }
  return response.ok ? waysOn(await response.text()) : UNKNOWN;
}

/**
 * The ways to sign in that people are offered. It asks for the public sign-in page, as a browser
 * does, so the LMS needs no permission in Keycloak.
 */
export async function fetchSignInWays(): Promise<SignInWays> {
  const settings = signInSettings();
  if (settings === null) {
    return UNKNOWN;
  }
  try {
    return await read(settings);
  } catch (error) {
    console.error('The sign-in page did not answer:', error instanceof Error ? error.name : '');
    return UNKNOWN;
  }
}
