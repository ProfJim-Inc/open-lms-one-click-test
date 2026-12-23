import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import {
  auth,
  extractWWWAuthenticateParams,
  type OAuthClientProvider,
} from '@modelcontextprotocol/sdk/client/auth.js';
import express, { type Express } from 'express';
import { expect } from 'vitest';
import { type FakeIdentityProvider } from '../../__tests__/identity-provider.js';

export interface LocalServer {
  url: string;
  close: () => Promise<void>;
}

export async function listen(makeApp: (url: string) => Express): Promise<LocalServer> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  try {
    server.on('request', makeApp(url));
  } catch (error) {
    await close();
    throw error;
  }
  return { url, close };
}

// The callbacks the assistants really use. As in Keycloak, each client allows only its own.
export const CALLBACKS: Record<string, string> = {
  'lms-claude': 'https://claude.ai/api/mcp/auth_callback',
  'lms-chatgpt': 'https://chatgpt.com/connector_platform_oauth_redirect',
};
const scope = 'mcp:read';
interface Grant {
  client: string;
  redirect: string;
  resource: string;
  challenge: string;
}

function discovery(issuer: string) {
  return {
    issuer,
    authorization_endpoint: issuer + '/authorize',
    token_endpoint: issuer + '/token',
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [scope],
  };
}

// Only the test learner's simulated browser has this signed-in session.
const session = 'session=' + randomUUID();

function consent(query: Record<string, unknown>, cookie: string | undefined): Grant | undefined {
  const { client_id: client, resource, code_challenge: challenge } = query;
  if (cookie !== session || query.response_type !== 'code' || query.scope !== scope) {
    return;
  }
  const redirect = CALLBACKS[String(client)];
  if (typeof client !== 'string' || !redirect || query.redirect_uri !== redirect) {
    return;
  }
  if (
    typeof resource !== 'string' ||
    typeof challenge !== 'string' ||
    query.code_challenge_method !== 'S256'
  ) {
    return;
  }
  return { client, redirect, resource, challenge };
}

function exchange(grant: Grant | undefined, form: Record<string, string>) {
  if (
    !grant ||
    form.client_id !== grant.client ||
    form.redirect_uri !== grant.redirect ||
    form.resource !== grant.resource
  ) {
    return false;
  }
  if (form.grant_type !== 'authorization_code' || !form.code_verifier) {
    return false;
  }
  return createHash('sha256').update(form.code_verifier).digest('base64url') === grant.challenge;
}

export interface SignInPages {
  issuer: string;
  authorize: string;
  token: string;
  /** Sent back with the code, as Keycloak names itself. */
  callback?: Record<string, string>;
}

/** The consent page and the token endpoint of a sign-in server, at the paths it uses. */
export function mountSignIn(
  app: Express,
  pages: SignInPages,
  signer: FakeIdentityProvider,
  subject: string,
): void {
  const codes = new Map<string, Grant>();
  app.get(pages.authorize, (req, res) => {
    const grant = consent(req.query, req.headers.cookie);
    if (!grant || req.headers['x-test-consent'] !== 'allow') {
      res.sendStatus(403);
      return;
    }
    const code = randomUUID();
    codes.set(code, grant);
    const callback = new URL(grant.redirect);
    const answer = { code, state: String(req.query.state), ...pages.callback };
    callback.search = new URLSearchParams(answer).toString();
    res.redirect(callback.href);
  });
  app.post(pages.token, express.urlencoded({ extended: false }), async (req, res) => {
    const form = req.body as Record<string, string>;
    const grant = codes.get(form.code);
    codes.delete(form.code);
    if (!grant || !exchange(grant, form)) {
      res.status(400).json({ error: 'invalid_grant' });
      return;
    }
    const token = await signer.token({
      iss: pages.issuer,
      sub: subject,
      aud: grant.resource,
      azp: grant.client,
      scope,
    });
    res.json({ access_token: token, token_type: 'Bearer', expires_in: 300, scope });
  });
}

export function startIssuer(signer: FakeIdentityProvider, subject: string) {
  return listen((issuer) => {
    const app = express();
    app.get('/.well-known/oauth-authorization-server', (_req, res) => {
      res.json(discovery(issuer));
    });
    mountSignIn(app, { issuer, authorize: '/authorize', token: '/token' }, signer, subject);
    return app;
  });
}

type ClientInformation = Awaited<ReturnType<OAuthClientProvider['clientInformation']>>;

/** How the assistant learns its client ID: someone typed it, or it asked with its own callback. */
function clientIdentity(clientId: string, issuer: string, typed: boolean) {
  let known: ClientInformation = typed ? { client_id: clientId, issuer } : undefined;
  return {
    clientInformation: () => known,
    ...(!typed && {
      saveClientInformation: (given: NonNullable<ClientInformation>) => {
        expect(given.client_id).toBe(clientId);
        known = given;
      },
    }),
  };
}

export async function authorize(
  serverUrl: string,
  issuer: string,
  clientId: string,
  { typed = true } = {},
) {
  const redirect = CALLBACKS[clientId];
  const response = await fetch(serverUrl, { method: 'POST' });
  expect(response.status).toBe(401);
  const { resourceMetadataUrl } = extractWWWAuthenticateParams(response);
  expect(resourceMetadataUrl?.href).toBe(
    new URL('/.well-known/oauth-protected-resource/mcp', serverUrl).href,
  );
  let verifier = '';
  let code = '';
  let access = '';
  const state = randomUUID();
  const provider: OAuthClientProvider = {
    redirectUrl: redirect,
    clientMetadata: { redirect_uris: [redirect], token_endpoint_auth_method: 'none', scope },
    ...clientIdentity(clientId, issuer, typed),
    tokens: () => undefined,
    saveTokens: (tokens) => {
      access = tokens.access_token;
    },
    state: () => state,
    saveCodeVerifier: (value) => {
      verifier = value;
    },
    codeVerifier: () => verifier,
    redirectToAuthorization: async (url) => {
      expect(url.origin).toBe(new URL(issuer).origin);
      const unapproved = await fetch(url, { redirect: 'manual', headers: { cookie: session } });
      expect(unapproved.status).toBe(403);
      const approved = await fetch(url, {
        redirect: 'manual',
        headers: { cookie: session, 'x-test-consent': 'allow' },
      });
      expect(approved.status).toBe(302);
      const callback = new URL(approved.headers.get('location') ?? '');
      expect(callback.searchParams.get('state')).toBe(state);
      code = callback.searchParams.get('code') ?? '';
    },
  };
  const options = { serverUrl, resourceMetadataUrl, scope };
  expect(await auth(provider, options)).toBe('REDIRECT');
  expect(await auth(provider, { ...options, authorizationCode: code })).toBe('AUTHORIZED');
  return access;
}
