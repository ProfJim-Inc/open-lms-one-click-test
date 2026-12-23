import type { NextRequest } from 'next/server';
import { sendTo } from '../../_auth/answers';
import { endSession, signOutUrl } from '../../_auth/oidc';
import { safeReturnTo } from '../../_auth/return-to';
import { signInSettings } from '../../_auth/settings';
import { REFRESH_TOKEN_COOKIE, clearTokens } from '../../_auth/token-cookies';
import { isSameOrigin } from '../../learner-api/learner-route';

const FORBIDDEN = 403;

/** The page the form names. The menus send none, and end on the home page. */
async function returnToOf(request: NextRequest): Promise<string> {
  const form = await request.formData().catch(() => null);
  const value = form?.get('returnTo');
  return safeReturnTo(typeof value === 'string' ? value : null);
}

async function whereNext(refreshToken: string | undefined, returnTo: string): Promise<string> {
  const settings = signInSettings();
  if (settings === null || (refreshToken && (await endSession(settings, refreshToken)))) {
    return returnTo;
  }
  // The session may still be open, also when this browser's own cookie has already run out.
  // Without this, the next person on a shared computer could sign in without a password.
  return signOutUrl(settings);
}

/** Signs out here and in Keycloak. A POST from our own pages only, so no link can trigger it. */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOrigin(request)) {
    return new Response(null, { status: FORBIDDEN });
  }
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const response = sendTo(await whereNext(refreshToken, await returnToOf(request)));
  clearTokens(response.cookies);
  return response;
}
