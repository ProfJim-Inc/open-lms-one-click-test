import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { refreshTokens, type TokenResult, type Tokens } from './oidc';
import { signInSettings, type SignInSettings } from './settings';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  fitsInCookies,
  tokenValues,
  writeTokens,
} from './token-cookies';

const SHARE_MS = 10_000;
const renewals = new Map<string, Promise<TokenResult>>();

/** One page sends several requests at once. They share one renewal instead of asking for each. */
export function renewOnce(settings: SignInSettings, refreshToken: string): Promise<TokenResult> {
  const running = renewals.get(refreshToken);
  if (running) {
    return running;
  }
  const renewal = refreshTokens(settings, refreshToken);
  renewals.set(refreshToken, renewal);
  setTimeout(() => renewals.delete(refreshToken), SHARE_MS).unref();
  void renewal.then(({ kind }) => kind === 'unavailable' && renewals.delete(refreshToken));
  return renewal;
}

/** The refresh token to use, or null when the access token still works or nobody is signed in. */
function dueForRenewal(request: NextRequest): string | null {
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  return refreshToken && !request.cookies.has(ACCESS_TOKEN_COOKIE) ? refreshToken : null;
}

/** Goes on to the page with the request as it now is: `proxy.ts` and this file may change it. */
const passOn = (request: NextRequest): NextResponse =>
  NextResponse.next({ request: { headers: request.headers } });

function carryOn(request: NextRequest, tokens: Tokens): NextResponse {
  for (const [name, value] of Object.entries(tokenValues(tokens))) {
    request.cookies.set(name, value);
  }
  const response = passOn(request);
  writeTokens(response.cookies, tokens);
  // Next.js lets shared caches keep a static page for a year, and this answer holds tokens.
  response.headers.set('cache-control', 'private, no-store');
  return response;
}

/**
 * Runs before every page and data route. When the access token has run out but the sign-in has
 * not, it gets a new one, for this request and for the browser.
 */
export async function renewSession(request: NextRequest): Promise<NextResponse> {
  const refreshToken = dueForRenewal(request);
  const settings = refreshToken === null ? null : signInSettings();
  if (refreshToken === null || settings === null) {
    return passOn(request);
  }
  const result = await renewOnce(settings, refreshToken);
  if (result.kind === 'ok' && fitsInCookies(result.tokens)) {
    return carryOn(request, result.tokens);
  }
  if (result.kind === 'unavailable') {
    return passOn(request); // the pages then say so, instead of "signed out" (session.ts)
  }
  // Signed out for this request only. Removing the browser's cookie here could remove a newer
  // one, when the person signed in again in another tab meanwhile. It expires by itself.
  request.cookies.delete(REFRESH_TOKEN_COOKIE);
  return passOn(request);
}
