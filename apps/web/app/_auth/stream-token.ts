import 'server-only';
import { cookies } from 'next/headers';
import { renewOnce } from './renew';
import { getAccessToken } from './session';
import { signInSettings } from './settings';
import { REFRESH_TOKEN_COOKIE, fitsInCookies, writeTokens } from './token-cookies';

export type StreamToken =
  { kind: 'token'; token: string } | { kind: 'signed_out' } | { kind: 'auth_unavailable' };

/**
 * The access token for a route that `proxy.ts` leaves out because it passes a file on, renewed
 * first when it has run out. Call it before the answer starts, which carries the new cookies.
 */
export async function streamToken(): Promise<StreamToken> {
  const token = await getAccessToken();
  if (token !== null) {
    return { kind: 'token', token };
  }
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH_TOKEN_COOKIE)?.value;
  const settings = refreshToken ? signInSettings() : null;
  if (!refreshToken || settings === null) {
    return { kind: 'signed_out' };
  }
  const result = await renewOnce(settings, refreshToken);
  if (result.kind !== 'ok') {
    return { kind: result.kind === 'refused' ? 'signed_out' : 'auth_unavailable' };
  }
  if (!fitsInCookies(result.tokens)) {
    return { kind: 'signed_out' };
  }
  writeTokens(jar, result.tokens);
  return { kind: 'token', token: result.tokens.access_token };
}
