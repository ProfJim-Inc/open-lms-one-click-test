import { type TestDb } from '@open-lms/db/testing';
import { type Express } from 'express';
import { AUDIENCE, ISSUER, type FakeIdentityProvider } from '../../__tests__/identity-provider.js';
import { createApp } from '../../app.js';
import { loadAssistantPrincipal } from '../../auth/principal.js';
import { assistantAccess } from '../access.js';

export const RESOURCE = 'https://learn.example.test/mcp';

/** The app with /mcp on, wired as `index.ts` wires it: a real token check, people from the tables. */
export function assistantApp(db: TestDb, idp: FakeIdentityProvider): Express {
  const env = {
    MCP_ENABLED: 'true',
    MCP_RESOURCE_URL: RESOURCE,
    OIDC_ISSUER: ISSUER,
    OIDC_AUDIENCE: AUDIENCE,
    OIDC_JWKS_URL: idp.jwksUrl.href,
  };
  return createApp({
    db,
    mcp: assistantAccess(env, (claims) => loadAssistantPrincipal(db, claims)),
  });
}

/** What Keycloak issues to an assistant client, with or without the `email` default scope. */
export function assistantToken(
  idp: FakeIdentityProvider,
  sub: string,
  email?: string,
): Promise<string> {
  return idp.token({
    sub,
    aud: RESOURCE,
    azp: 'lms-claude',
    scope: email ? 'openid email mcp:read' : 'openid mcp:read',
    email,
    email_verified: email ? true : undefined,
  });
}
