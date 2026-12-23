import type { Express } from 'express';
import { ASSISTANT_SCOPE } from '../auth/assistant-grant.js';
import type { AssistantAccess } from './access.js';

export const REGISTRATION_PATH = '/mcp/register';

type SignIn = Pick<AssistantAccess, 'issuer' | 'resource'>;

// Every scope scripts/register-mcp-client.mjs gives both clients. Keycloak refuses a whole
// sign-in that asks for any other, so the realm's longer list is not repeated here.
const SCOPES = ['openid', 'email', 'profile', 'offline_access', ASSISTANT_SCOPE];

/** Only Keycloak's addresses can be worked out from its issuer, so only it is described. */
export const isKeycloak = (issuer: string): boolean =>
  /\/realms\/[^/]+$/.test(new URL(issuer).pathname);

function document({ issuer, resource }: SignIn) {
  const keycloak = issuer + '/protocol/openid-connect';
  return {
    issuer,
    authorization_endpoint: keycloak + '/auth',
    token_endpoint: keycloak + '/token',
    revocation_endpoint: keycloak + '/revoke',
    jwks_uri: keycloak + '/certs',
    registration_endpoint: new URL(REGISTRATION_PATH, resource).href,
    scopes_supported: SCOPES,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    // Keycloak names itself in the callback, and ChatGPT picks its callback by this.
    authorization_response_iss_parameter_supported: true,
  };
}

/**
 * Keycloak's own details, with the LMS as the place to get a client ID. Assistants look for this
 * on the sign-in host before Keycloak's document, so it counts only where the proxy sends that
 * one address here. Without it they read Keycloak's, and someone types the client ID.
 */
export function mountSignInMetadata(app: Pick<Express, 'get'>, signIn: SignIn): void {
  const path = '/.well-known/oauth-authorization-server' + new URL(signIn.issuer).pathname;
  app.get(path, (_req, res) => {
    res.set('Cache-Control', 'no-store').json(document(signIn));
  });
}
