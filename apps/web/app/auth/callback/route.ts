import type { NextRequest } from 'next/server';
import { sendTo, sendToProblem } from '../../_auth/answers';
import { ATTEMPT_COOKIE, ATTEMPT_PATH, unpackAttempt } from '../../_auth/attempt';
import { exchangeCode } from '../../_auth/oidc';
import { signInSettings } from '../../_auth/settings';
import { cookieOptions, fitsInCookies, writeTokens } from '../../_auth/token-cookies';

/**
 * Keycloak sends the browser back here with a one-time code. A failure keeps the attempt: another
 * tab may still be signing in, and trying again needs to know the page the person wanted.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const settings = signInSettings();
  if (settings === null) {
    return sendToProblem('not_configured');
  }
  const query = request.nextUrl.searchParams;
  const code = query.get('code');
  const attempt = unpackAttempt(request.cookies.get(ATTEMPT_COOKIE)?.value);
  // Only the browser that started this sign-in may finish it.
  if (attempt === null || code === null || query.get('state') !== attempt.state) {
    return sendToProblem('failed');
  }
  const result = await exchangeCode(settings, code, attempt.verifier);
  if (result.kind !== 'ok') {
    return sendToProblem(result.kind === 'refused' ? 'failed' : 'unavailable');
  }
  if (!fitsInCookies(result.tokens)) {
    return sendToProblem('failed');
  }
  const response = sendTo(attempt.returnTo);
  writeTokens(response.cookies, result.tokens);
  response.cookies.set(ATTEMPT_COOKIE, '', cookieOptions(ATTEMPT_PATH, 0));
  return response;
}
