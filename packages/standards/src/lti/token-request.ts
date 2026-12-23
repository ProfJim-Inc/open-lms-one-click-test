import { one, type Params } from './params.js';
import { CLIENT_ASSERTION_TYPE, SUPPORTED_SCOPES } from './vocabulary.js';

/** RFC 6749 5.2 codes. A client assertion that fails is a failed client check: `invalid_client`. */
export type TokenError =
  'invalid_request' | 'invalid_client' | 'unsupported_grant_type' | 'invalid_scope';

export const TOKEN_ERROR_STATUS: Record<TokenError, number> = {
  invalid_request: 400,
  invalid_client: 401,
  unsupported_grant_type: 400,
  invalid_scope: 400,
};

export type TokenRequestResult =
  | { ok: true; assertion: string; scopes: string[] }
  | { ok: false; error: TokenError; description: string };

const refuse = (error: TokenError, description: string): TokenRequestResult => ({
  ok: false,
  error,
  description,
});

/** The supported scopes among those asked for, each once, in the order asked. */
function grantable(scope: string | undefined): string[] {
  const asked = (scope ?? '').split(' ').filter(Boolean);
  return [...new Set(asked)].filter((name) => SUPPORTED_SCOPES.includes(name));
}

/** Reads a client credentials token request whose client is checked by a signed assertion. */
export function readTokenRequest(params: Params): TokenRequestResult {
  const grant = one(params, 'grant_type');
  if (grant === undefined) {
    return refuse('invalid_request', 'grant_type is missing');
  }
  if (grant !== 'client_credentials') {
    return refuse('unsupported_grant_type', 'Only client_credentials is supported');
  }
  const assertion = one(params, 'client_assertion');
  if (one(params, 'client_assertion_type') !== CLIENT_ASSERTION_TYPE || assertion === undefined) {
    return refuse('invalid_client', 'Send a signed client_assertion of the jwt-bearer type');
  }
  const scopes = grantable(one(params, 'scope'));
  if (scopes.length === 0) {
    return refuse('invalid_scope', 'Ask for at least one scope this platform grants');
  }
  return { ok: true, assertion, scopes };
}
