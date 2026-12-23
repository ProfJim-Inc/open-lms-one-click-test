import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { CALLBACK_PATH, CLIENT_ID, type SignInSettings } from './settings';

/** The authorization code flow with PKCE, against Keycloak's own endpoints. */

const TIMEOUT_MS = 8000;
const RANDOM_BYTES = 32;
const ENDPOINTS = '/protocol/openid-connect';

const TokenBody = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive(),
  refresh_expires_in: z.number().nonnegative().optional(),
});

export type Tokens = z.infer<typeof TokenBody>;

/** `refused`: Keycloak said no, so asking again will not help. `unavailable`: no usable answer. */
export type TokenResult = { kind: 'ok'; tokens: Tokens } | { kind: 'refused' | 'unavailable' };

export const randomToken = (): string => randomBytes(RANDOM_BYTES).toString('base64url');

export interface SignInHints {
  /** The alias of a school's own sign-in, to go straight to it. */
  provider?: string | null;
}

export function authorizationUrl(
  settings: SignInSettings,
  request: { state: string; verifier: string } & SignInHints,
): string {
  const url = new URL(`${settings.issuer}${ENDPOINTS}/auth`);
  const challenge = createHash('sha256').update(request.verifier).digest('base64url');
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: settings.webUrl + CALLBACK_PATH,
    response_type: 'code',
    scope: 'openid email profile',
    state: request.state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    ...(request.provider ? { kc_idp_hint: request.provider } : {}),
  }).toString();
  return url.href;
}

const post = (settings: SignInSettings, path: string, fields: Record<string, string>) =>
  fetch(`${settings.internalIssuer}${ENDPOINTS}/${path}`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: CLIENT_ID, ...fields }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

const ENDED = 'invalid_grant';
const errorCode = (body: unknown): string | undefined =>
  z.object({ error: z.string() }).safeParse(body).data?.error;

async function requestTokens(
  settings: SignInSettings,
  fields: Record<string, string>,
): Promise<TokenResult> {
  try {
    const response = await post(settings, 'token', fields);
    const body: unknown = await response.json();
    if (response.ok) {
      return { kind: 'ok', tokens: TokenBody.parse(body) };
    }
    const code = errorCode(body);
    // The code names a setting to fix, for example invalid_client. It holds nothing private.
    console.error('Keycloak refused a token request:', response.status, code ?? 'unknown');
    return { kind: code === ENDED ? 'refused' : 'unavailable' };
  } catch (error) {
    console.error('Keycloak did not answer:', error instanceof Error ? error.name : 'unknown');
    return { kind: 'unavailable' };
  }
}

export const exchangeCode = (settings: SignInSettings, code: string, verifier: string) =>
  requestTokens(settings, {
    grant_type: 'authorization_code',
    redirect_uri: settings.webUrl + CALLBACK_PATH,
    code,
    code_verifier: verifier,
  });

export const refreshTokens = (settings: SignInSettings, refreshToken: string) =>
  requestTokens(settings, { grant_type: 'refresh_token', refresh_token: refreshToken });

/** Ends the Keycloak session. True when it is over, also when it had already ended. */
export async function endSession(settings: SignInSettings, refreshToken: string): Promise<boolean> {
  try {
    const response = await post(settings, 'logout', { refresh_token: refreshToken });
    return response.ok || errorCode(await response.json()) === ENDED;
  } catch {
    return false;
  }
}

/** Keycloak's own sign-out page, for when this server could not end the session itself. */
export function signOutUrl(settings: SignInSettings): string {
  const url = new URL(`${settings.issuer}${ENDPOINTS}/logout`);
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    post_logout_redirect_uri: `${settings.webUrl}/`,
  }).toString();
  return url.href;
}
