import { randomBytes } from 'node:crypto';
import { type Express } from 'express';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  jwtVerify,
  SignJWT,
  type JWK,
  type JWTPayload,
} from 'jose';
import request from 'supertest';
import { lti } from '@open-lms/standards';
import { type LtiOptions } from '../lti/context.js';
import { type Fetch } from '../lti/tool-fetch.js';

export const LMS = 'https://lms.example.test';
export const TOOL = 'https://tool.example.test';
/** The web app, where the learner's browser posts the launch from. */
export const WEB = 'https://web.example.test';

/** LTI switched on, as an install would set it; the key is made at run time. */
export const ltiOptions = (overrides: Partial<LtiOptions> = {}): LtiOptions => ({
  settings: {
    ok: true,
    settings: {
      publicUrl: LMS,
      keyEncryptionKeys: { current: randomBytes(32) },
      allowHttpTools: false,
      frameAncestors: [WEB],
    },
  },
  installMode: 'internal-only',
  ...overrides,
});

export interface Form {
  action: string;
  fields: Record<string, string>;
}

/** The auto-post page as a browser reads it: where the form goes and what it carries. */
export function formOf(html: string): Form {
  const action = /<form method="post" action="([^"]*)">/.exec(html)?.[1] ?? '';
  const fields: Record<string, string> = {};
  for (const [, name, value] of html.matchAll(
    /<input type="hidden" name="([^"]+)" value="([^"]*)">/g,
  )) {
    fields[name] = value.replaceAll('&amp;', '&').replaceAll('&quot;', '"');
  }
  return { action: action.replaceAll('&amp;', '&'), fields };
}

export interface Login {
  url: URL;
  cookie: string;
  /** The whole Set-Cookie header, attributes and all. */
  setCookie?: string;
}

/**
 * The tool's side of LTI 1.3 and AGS 2.0, kept to what the IMS flow asks of a tool: it signs
 * its own assertions with a key made here, and checks what the LMS sends against `/lti/jwks`.
 */
export async function testTool(server: () => Express) {
  const kid = 'tool-key-1';
  const pair = await generateKeyPair('RS256', { extractable: true });
  const publicJwk: JWK = { ...(await exportJWK(pair.publicKey)), kid, alg: 'RS256', use: 'sig' };
  const keySet = { keys: [publicJwk] };

  /** Serves the tool's key set to the LMS without a network. */
  const fetch: Fetch = (url) =>
    Promise.resolve(
      String(url) === `${TOOL}/jwks`
        ? new Response(JSON.stringify(keySet), { status: 200 })
        : new Response('not here', { status: 404 }),
    );

  const registration = (overrides: object = {}) => ({
    name: 'Practice coach',
    loginUrl: `${TOOL}/login`,
    redirectUris: [`${TOOL}/launch`],
    targetLinkUri: `${TOOL}/launch`,
    key: { kind: 'jwks_url', url: `${TOOL}/jwks` },
    ...overrides,
  });

  /** Posts the launch from the LMS answer, as the learner's browser does; returns the redirect. */
  async function start(
    launch: { launchId: string; startKey: string },
    origin = WEB,
  ): Promise<Login> {
    const res = await request(server())
      .post('/lti/start')
      .set('Origin', origin)
      .type('form')
      .send({ launch: launch.launchId, key: launch.startKey });
    if (res.status !== 303) {
      throw new Error(`start answered ${res.status}`);
    }
    const setCookie = String(res.headers['set-cookie']?.[0] ?? '');
    const cookie = setCookie.split(';')[0];
    return { url: new URL(res.headers.location as string), cookie, setCookie };
  }

  /** The tool's authentication request, with the browser's cookie unless told otherwise. */
  const authenticate = (
    login: Login,
    overrides: Record<string, string> = {},
    cookie = login.cookie,
  ) => {
    const nonce = randomBytes(16).toString('hex');
    const query = {
      scope: 'openid',
      response_type: 'id_token',
      response_mode: 'form_post',
      prompt: 'none',
      client_id: login.url.searchParams.get('client_id') ?? '',
      redirect_uri: `${TOOL}/launch`,
      login_hint: login.url.searchParams.get('login_hint') ?? '',
      lti_message_hint: login.url.searchParams.get('lti_message_hint') ?? '',
      nonce,
      state: 'tool-state-1',
      ...overrides,
    };
    return { nonce, sent: request(server()).get('/lti/auth').query(query).set('Cookie', cookie) };
  };

  /** Checks an id_token as a tool must: signature by `kid`, issuer, audience and nonce. */
  async function verifyIdToken(idToken: string, clientId: string, nonce: string) {
    const jwks = (await request(server()).get('/lti/jwks')).body as { keys: JWK[] };
    const { payload } = await jwtVerify(idToken, createLocalJWKSet(jwks), {
      issuer: LMS,
      audience: clientId,
      algorithms: ['RS256'],
    });
    if (payload.nonce !== nonce) {
      throw new Error('the nonce came back changed');
    }
    return payload;
  }

  /** A client assertion for the token endpoint (RFC 7523). */
  const assertion = (clientId: string, claims: JWTPayload = {}, key = pair.privateKey) => {
    const iat = Math.floor(Date.now() / 1000);
    return new SignJWT({
      iss: clientId,
      sub: clientId,
      aud: `${LMS}/lti/token`,
      iat,
      exp: iat + 120,
      jti: crypto.randomUUID(),
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid })
      .sign(key);
  };

  const askToken = (signed: string, scope: string = lti.AGS_SCOPES.score) =>
    request(server()).post('/lti/token').type('form').send({
      grant_type: 'client_credentials',
      client_assertion_type: lti.CLIENT_ASSERTION_TYPE,
      client_assertion: signed,
      scope,
    });

  const postScore = (token: string, lineItem: string, score: object) =>
    request(server())
      .post(`${new URL(lineItem).pathname}/scores`)
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', lti.MEDIA_TYPES.score)
      .send(JSON.stringify(score));

  return {
    /** A request to the LMS, as the browser or the tool sends it. */
    raw: () => request(server()),
    publicJwk,
    fetch,
    registration,
    start,
    authenticate,
    verifyIdToken,
    assertion,
    askToken,
    postScore,
  };
}

export type TestTool = Awaited<ReturnType<typeof testTool>>;
