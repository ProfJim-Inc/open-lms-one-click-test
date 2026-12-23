import { discoverIssuer, discoveryFailureReason } from '../config.js';
import { ApiError } from '../errors.js';
import { type Log } from '../http/request-context.js';
import { type Authenticate } from '../http/route.js';
import { type Principal } from './principal.js';
import { loadVerifierSettings, signInProblem } from './settings.js';
import { lazyVerifier, type TokenClaims, type VerifyToken } from './token.js';

type Env = Record<string, string | undefined>;
type LoadPrincipal = (claims: TokenClaims) => Promise<Principal>;

// Without sign-in wired, nothing behind it opens.
export const signInNotWired: Authenticate = () =>
  Promise.reject(new ApiError('auth_unavailable', 'Sign-in is not available right now'));

const BEARER = /^Bearer (\S+)$/i;

/** Reads the access token from the Authorization header and returns the person it belongs to. */
export function createAuthenticate(verify: VerifyToken, load: LoadPrincipal): Authenticate {
  return async (req) => {
    const token = BEARER.exec(req.headers.authorization ?? '')?.[1];
    if (!token) {
      throw new ApiError('unauthenticated', 'Sign in to continue');
    }
    return load(await verify(token));
  };
}

async function waitForIssuer(env: Env, fetchFn: typeof fetch, log: Log): Promise<string> {
  let delay = 1000;
  for (let attempt = 1; ; attempt++) {
    let reason = 'no private discovery address';
    try {
      const issuer = await discoverIssuer(env, fetchFn);
      if (issuer) {
        return issuer;
      }
    } catch (error) {
      reason = discoveryFailureReason(error);
    }
    log({
      level: 'warn',
      msg: 'sign-in issuer discovery failed, retrying',
      attempt,
      reason,
      retryInMs: delay,
    });
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(delay * 2, 30_000);
  }
}

/** Never hold up listen(): on Render, Keycloak itself waits for the API port. */
export function startSignIn(
  { OIDC_ISSUER, OIDC_AUDIENCE, OIDC_JWKS_URL, OIDC_REALM }: Env,
  load: LoadPrincipal,
  log: Log,
  fetchFn: typeof fetch = fetch,
): Authenticate {
  const env = { OIDC_ISSUER, OIDC_AUDIENCE, OIDC_JWKS_URL, OIDC_REALM };
  const problem = signInProblem(env);
  if (problem) {
    log({ level: 'error', msg: `${problem}. Routes that need sign-in answer 503.` });
    return signInNotWired;
  }

  const withIssuer = (issuer: string): Authenticate => {
    const pinned = { ...env, OIDC_ISSUER: issuer };
    log({ level: 'info', msg: 'sign-in issuer found', issuer });
    return createAuthenticate(
      lazyVerifier(() => loadVerifierSettings(pinned, fetchFn)),
      load,
    );
  };
  if (env.OIDC_ISSUER) {
    return withIssuer(env.OIDC_ISSUER);
  }

  let authenticate = signInNotWired;
  void waitForIssuer(env, fetchFn, log).then((issuer) => {
    authenticate = withIssuer(issuer);
  });
  return (req) => authenticate(req);
}
