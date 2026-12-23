import { one, type Params } from './params.js';

/** What the platform puts in a third-party initiated login (LTI Security Framework 5.1.1.1). */
export interface LoginInitiation {
  /** The tool's OIDC login initiation address. */
  loginUrl: string;
  issuer: string;
  loginHint: string;
  targetLinkUri: string;
  messageHint: string;
  clientId: string;
  deploymentId: string;
}

/** The address the learner's browser is sent to, to start a launch at the tool. */
export function loginInitiationUrl(login: LoginInitiation): string {
  const url = new URL(login.loginUrl);
  const params: Record<string, string> = {
    iss: login.issuer,
    login_hint: login.loginHint,
    target_link_uri: login.targetLinkUri,
    lti_message_hint: login.messageHint,
    client_id: login.clientId,
    lti_deployment_id: login.deploymentId,
  };
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  return url.href;
}

export interface Registration {
  clientId: string;
  redirectUris: readonly string[];
}

export interface AuthRequest {
  redirectUri: string;
  loginHint: string;
  messageHint: string;
  nonce: string;
  state: string | undefined;
}

export type AuthError =
  'invalid_request' | 'invalid_scope' | 'unsupported_response_type' | 'unauthorized_client';

/**
 * A refusal. `redirectUri` is set only once the address is known to be the tool's own, so an
 * error is never posted anywhere else; `state` only when it is one the tool could have sent.
 */
export type AuthRequestResult =
  | { ok: true; request: AuthRequest }
  | { ok: false; error: AuthError; reason: string; redirectUri?: string; state?: string };

const MAX_STATE = 2048;
const NONCE = /^[\x21-\x7e]{1,255}$/;

interface Check {
  error: AuthError;
  reason: string;
  holds: (params: Params) => boolean;
}

const CHECKS: readonly Check[] = [
  {
    error: 'invalid_scope',
    reason: 'scope must hold openid',
    holds: (p) => (one(p, 'scope') ?? '').split(' ').includes('openid'),
  },
  {
    error: 'unsupported_response_type',
    reason: 'response_type must be id_token',
    holds: (p) => one(p, 'response_type') === 'id_token',
  },
  {
    error: 'invalid_request',
    reason: 'response_mode must be form_post',
    holds: (p) => one(p, 'response_mode') === 'form_post',
  },
  {
    error: 'invalid_request',
    reason: 'prompt must be none',
    holds: (p) => one(p, 'prompt') === 'none',
  },
  {
    error: 'invalid_request',
    reason: 'login_hint is missing',
    holds: (p) => one(p, 'login_hint') !== undefined,
  },
  {
    error: 'invalid_request',
    reason: 'lti_message_hint is missing',
    holds: (p) => one(p, 'lti_message_hint') !== undefined,
  },
  {
    error: 'invalid_request',
    reason: 'nonce must be 1 to 255 printable characters',
    holds: (p) => NONCE.test(one(p, 'nonce') ?? ''),
  },
  {
    error: 'invalid_request',
    reason: `state must be at most ${MAX_STATE} characters`,
    holds: (p) => (one(p, 'state') ?? '').length <= MAX_STATE,
  },
];

/**
 * Checks the tool's authentication request against its registration. The redirect address must
 * equal a registered one exactly: no prefix match and no normalising, as the framework requires.
 * The caller still checks that both hints are the ones it issued, for the person launching.
 */
export function readAuthRequest(params: Params, registration: Registration): AuthRequestResult {
  if (one(params, 'client_id') !== registration.clientId) {
    return {
      ok: false,
      error: 'unauthorized_client',
      reason: 'client_id is not the tool of this launch',
    };
  }
  const redirectUri = one(params, 'redirect_uri');
  if (redirectUri === undefined || !registration.redirectUris.includes(redirectUri)) {
    return { ok: false, error: 'invalid_request', reason: 'redirect_uri is not registered' };
  }
  const failed = CHECKS.find((check) => !check.holds(params));
  if (failed) {
    const state = one(params, 'state');
    const answerable = state !== undefined && state.length <= MAX_STATE ? state : undefined;
    return {
      ok: false,
      error: failed.error,
      reason: failed.reason,
      redirectUri,
      state: answerable,
    };
  }
  return {
    ok: true,
    request: {
      redirectUri,
      loginHint: one(params, 'login_hint') as string,
      messageHint: one(params, 'lti_message_hint') as string,
      nonce: one(params, 'nonce') as string,
      state: one(params, 'state'),
    },
  };
}
