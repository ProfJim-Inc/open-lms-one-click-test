import 'server-only';
import type { Tokens } from './oidc';
import { usesHttps } from './settings';

export const ACCESS_TOKEN_COOKIE = 'lms_access_token';
export const REFRESH_TOKEN_COOKIE = 'lms_refresh_token';
// A browser drops a cookie over 4096 bytes without a word, and someone in many groups has a
// longer token than that. All of it has to fit the 8 KB header line common proxies allow.
const SECOND_PART = `${ACCESS_TOKEN_COOKIE}.1`;
const PART_LENGTH = 3500;
const MAX_LENGTH = 7000;
// The access cookie goes a little before its token does, so the next request gets a new one.
const RENEW_EARLY_SECONDS = 30;

/** What both `cookies()` and a request's or response's `cookies` can do. */
interface CookieReader {
  get: (name: string) => { value: string } | undefined;
}
interface CookieWriter {
  set: (name: string, value: string, options: CookieOptions) => unknown;
}
interface CookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  path: string;
  maxAge?: number;
}

export const cookieOptions = (path: string, maxAge?: number): CookieOptions => ({
  httpOnly: true,
  secure: usesHttps(),
  sameSite: 'lax',
  path,
  ...(maxAge === undefined ? {} : { maxAge }),
});

export const readAccessToken = (jar: CookieReader): string =>
  (jar.get(ACCESS_TOKEN_COOKIE)?.value ?? '') + (jar.get(SECOND_PART)?.value ?? '');

/** Says so in the log when they do not fit, because the person only sees that sign-in failed. */
export function fitsInCookies({ access_token: access, refresh_token: refresh }: Tokens): boolean {
  const refreshLength = refresh?.length ?? 0;
  const fits = refreshLength <= PART_LENGTH && access.length + refreshLength <= MAX_LENGTH;
  if (!fits) {
    console.error('Sign-in failed: the token is too long for cookies. Is it full of groups?');
  }
  return fits;
}

/** The cookies to set for new tokens. An empty value means: remove it. */
export function tokenValues(tokens: Tokens): Record<string, string> {
  return {
    [ACCESS_TOKEN_COOKIE]: tokens.access_token.slice(0, PART_LENGTH),
    [SECOND_PART]: tokens.access_token.slice(PART_LENGTH),
    [REFRESH_TOKEN_COOKIE]: tokens.refresh_token ?? '',
  };
}

export function writeTokens(jar: CookieWriter, tokens: Tokens): void {
  const lifetime = tokens.expires_in;
  const accessAge = Math.floor(Math.max(lifetime - RENEW_EARLY_SECONDS, lifetime / 2));
  // Keycloak answers 0 for a refresh token without an end of its own.
  const refreshAge = tokens.refresh_expires_in || undefined;
  for (const [name, value] of Object.entries(tokenValues(tokens))) {
    const age = name === REFRESH_TOKEN_COOKIE ? refreshAge : accessAge;
    jar.set(name, value, cookieOptions('/', value === '' ? 0 : age));
  }
}

export function clearTokens(jar: CookieWriter): void {
  for (const name of [ACCESS_TOKEN_COOKIE, SECOND_PART, REFRESH_TOKEN_COOKIE]) {
    jar.set(name, '', cookieOptions('/', 0));
  }
}
