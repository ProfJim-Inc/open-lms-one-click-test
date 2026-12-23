import { createAuthenticate } from '../auth/authenticate.js';
import type { Principal } from '../auth/principal.js';
import { loadVerifierSettings, signInProblem } from '../auth/settings.js';
import { lazyVerifier, type TokenClaims } from '../auth/token.js';
import type { Authenticate } from '../http/route.js';
import { connectorName, mcpEnabled } from './settings.js';

export interface AssistantAccess {
  /** What an assistant can call the connector. */
  name: string;
  resource: string;
  issuer: string;
  authenticate: Authenticate;
}

function secure(url: URL): boolean {
  return (
    url.protocol === 'https:' ||
    (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  );
}

function resourceUrl(value: string | undefined): string {
  const invalid = new Error('Set MCP_RESOURCE_URL to the public HTTPS URL ending in /mcp');
  if (!value || !URL.canParse(value)) {
    throw invalid;
  }
  const url = new URL(value);
  if (!secure(url) || value !== url.origin + '/mcp') {
    throw invalid;
  }
  return value;
}

/**
 * A separate verifier pins the issuer and resource at startup. Never use the request Host.
 * `load` must read the stored roles only: an assistant token carries no groups to sync from.
 */
export function assistantAccess(
  env: Record<string, string | undefined>,
  load: (claims: TokenClaims) => Promise<Principal>,
): AssistantAccess | undefined {
  if (!mcpEnabled(env)) {
    return undefined;
  }
  const resource = resourceUrl(env.MCP_RESOURCE_URL);
  const issuer = env.OIDC_ISSUER;
  if (!issuer) {
    // The metadata names the sign-in server before the API may have found one, so it must be set.
    throw new Error(
      'MCP needs OIDC_ISSUER set explicitly; an issuer discovered at start-up is not advertised to assistants',
    );
  }
  if (signInProblem(env) || !secure(new URL(issuer)) || resource === env.OIDC_AUDIENCE) {
    throw new Error('MCP needs OIDC_ISSUER and a distinct web OIDC_AUDIENCE');
  }
  const settings = {
    OIDC_ISSUER: issuer,
    OIDC_JWKS_URL: env.OIDC_JWKS_URL,
    OIDC_AUDIENCE: resource,
  };
  const verify = lazyVerifier(async () => ({
    ...(await loadVerifierSettings(settings)),
    assistant: true,
  }));
  const authenticate = createAuthenticate(verify, load);
  return { name: connectorName(env), resource, issuer, authenticate };
}

export interface AssistantStart {
  access?: AssistantAccess;
  /** MCP is switched on but its settings cannot be used, so /mcp stays off until they are fixed. */
  broken: boolean;
}

/**
 * Reads the MCP settings at start-up. A bad one leaves /mcp off rather than the whole API down:
 * it is reported once, in a line that names the setting, and as `broken` for /ready to show.
 */
export function startAssistantAccess(
  env: Record<string, string | undefined>,
  load: (claims: TokenClaims) => Promise<Principal>,
  logError: (line: string) => void,
): AssistantStart {
  try {
    return { access: assistantAccess(env, load), broken: false };
  } catch (err) {
    logError(`${(err as Error).message}. The MCP endpoint stays off until then.`);
    return { broken: true };
  }
}
