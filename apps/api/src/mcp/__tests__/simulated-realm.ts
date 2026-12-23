import express from 'express';
import { type FakeIdentityProvider } from '../../__tests__/identity-provider.js';
import { listen, mountSignIn, type LocalServer } from './simulated-assistant.js';

const REALM = '/realms/lms';
const PROTOCOL = REALM + '/protocol/openid-connect';

export interface Realm extends LocalServer {
  issuer: string;
  /** Sends the one address the LMS answers on the sign-in host to it. Undefined takes that away. */
  routeTo: (lms: string | undefined) => void;
}

/** What Keycloak says about itself: it names a registration address that turns strangers away. */
function keycloakDocument(origin: string) {
  return {
    issuer: origin + REALM,
    authorization_endpoint: origin + PROTOCOL + '/auth',
    token_endpoint: origin + PROTOCOL + '/token',
    jwks_uri: origin + PROTOCOL + '/certs',
    registration_endpoint: origin + REALM + '/clients-registrations/openid-connect',
    response_types_supported: ['code'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    code_challenge_methods_supported: ['plain', 'S256'],
    token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
    authorization_response_iss_parameter_supported: true,
  };
}

/** A sign-in server laid out as Keycloak is, behind a proxy that can send one address to the LMS. */
export async function startRealm(signer: FakeIdentityProvider, subject: string): Promise<Realm> {
  let lms: string | undefined;
  const server = await listen((origin) => {
    const app = express();
    const issuer = origin + REALM;
    app.get('/.well-known/oauth-authorization-server' + REALM, async (req, res) => {
      const answer = lms && (await fetch(lms + req.originalUrl));
      if (!answer || !answer.ok) {
        res.sendStatus(404);
        return;
      }
      res.json(await answer.json());
    });
    app.get(REALM + '/.well-known/openid-configuration', (_req, res) => {
      res.json(keycloakDocument(origin));
    });
    app.post(REALM + '/clients-registrations/openid-connect', (_req, res) => {
      res.status(403).json({ error: 'insufficient_scope' });
    });
    const pages = {
      issuer,
      authorize: PROTOCOL + '/auth',
      token: PROTOCOL + '/token',
      callback: { iss: issuer },
    };
    mountSignIn(app, pages, signer, subject);
    return app;
  });
  return {
    ...server,
    issuer: server.url + REALM,
    routeTo: (url) => {
      lms = url;
    },
  };
}
