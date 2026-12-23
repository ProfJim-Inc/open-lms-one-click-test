import type { NextRequest, NextResponse } from 'next/server';
import { PROBLEM_PATH, postTo, sendTo, sendToProblem } from '../../_auth/answers';
import {
  ATTEMPT_COOKIE,
  ATTEMPT_PATH,
  ATTEMPT_SECONDS,
  packAttempt,
  unpackAttempt,
  type SignInAttempt,
} from '../../_auth/attempt';
import { authorizationUrl, randomToken } from '../../_auth/oidc';
import { safeReturnTo } from '../../_auth/return-to';
import { signInSettings } from '../../_auth/settings';
import { cookieOptions } from '../../_auth/token-cookies';
import { isSameOrigin } from '../../learner-api/learner-route';

const MAX_PATH = 1000;
const MAX_HINT = 254;
const FORBIDDEN = 403;

/** Trying again from the problem page goes on to the page the failed attempt was for. */
function wantedPage(request: NextRequest): string | null | undefined {
  const asked = request.nextUrl.searchParams.get('returnTo');
  return asked?.split('?')[0] === PROBLEM_PATH
    ? unpackAttempt(request.cookies.get(ATTEMPT_COOKIE)?.value)?.returnTo
    : asked;
}

function newAttempt(wanted: string): SignInAttempt {
  const returnTo = wanted.length > MAX_PATH ? '/' : wanted;
  return { state: randomToken(), verifier: randomToken(), returnTo };
}

function remember(response: NextResponse, attempt: SignInAttempt): Response {
  const options = cookieOptions(ATTEMPT_PATH, ATTEMPT_SECONDS);
  response.cookies.set(ATTEMPT_COOKIE, packAttempt(attempt), options);
  return response;
}

/** `?returnTo=` is the page to open afterwards. `provider` is an optional hint. */
export function GET(request: NextRequest): Response {
  const settings = signInSettings();
  if (settings === null) {
    return sendToProblem('not_configured');
  }
  const query = request.nextUrl.searchParams;
  const wanted = safeReturnTo(wantedPage(request));
  const attempt = newAttempt(wanted);
  const response = sendTo(
    authorizationUrl(settings, {
      ...attempt,
      provider: query.get('provider')?.slice(0, MAX_HINT),
    }),
  );
  return remember(response, attempt);
}

/** The same with the email of who is signing in. It goes on in the body, so no address ever has it. */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOrigin(request)) {
    return new Response(null, { status: FORBIDDEN });
  }
  const settings = signInSettings();
  if (settings === null) {
    return sendToProblem('not_configured');
  }
  const form = await request.formData().catch(() => null);
  const field = (name: string): string => {
    const value = form?.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  const attempt = newAttempt(safeReturnTo(field('returnTo')));
  const address = authorizationUrl(settings, attempt);
  const email = field('email').slice(0, MAX_HINT);
  return remember(email ? postTo(address, { login_hint: email }) : sendTo(address), attempt);
}
