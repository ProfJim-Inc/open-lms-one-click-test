import { createServer, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, SignJWT, type JWK, type JWTPayload } from 'jose';

export const ISSUER = 'https://sign-in.example.test/realms/lms';
export const AUDIENCE = 'lms-web';

type Signer = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];

export interface FakeIdentityProvider {
  jwksUrl: URL;
  discoveryUrl: string;
  /** How many times the keys were fetched. */
  keyFetches: () => number;
  /** Makes the key address answer with this status from now on. */
  failWith: (status: number) => void;
  token: (claims?: JWTPayload, options?: TokenOptions) => Promise<string>;
  otherKey: Signer;
  publicJwk: JWK;
  close: () => Promise<void>;
}

export interface TokenOptions {
  key?: Signer;
  kid?: string;
  expiresIn?: string | null;
  /** The `typ` of the token header, as RFC 9068 access tokens set it. */
  headerType?: string;
}

const KID = 'key-1';

function listen(server: Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve((server.address() as AddressInfo).port);
    });
  });
}

/** A local sign-in server: real keys over real HTTP, and tokens signed like an access token. */
export async function startIdentityProvider(): Promise<FakeIdentityProvider> {
  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
  const other = await generateKeyPair('RS256');
  const publicJwk = { ...(await exportJWK(publicKey)), kid: KID, alg: 'RS256', use: 'sig' };
  let fetches = 0;
  let status = 200;
  let base = '';
  const server = createServer((req, res) => {
    const body = req.url?.endsWith('/certs')
      ? { keys: [publicJwk] }
      : { issuer: ISSUER, jwks_uri: `${base}/certs` };
    fetches += req.url?.endsWith('/certs') ? 1 : 0;
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  });
  base = `http://127.0.0.1:${await listen(server)}`;

  const token = (claims: JWTPayload = {}, options: TokenOptions = {}): Promise<string> => {
    const payload = {
      iss: ISSUER,
      aud: AUDIENCE,
      sub: 'subject-1',
      typ: 'Bearer',
      email: 'ada@example.test',
      email_verified: true,
      ...claims,
    };
    const jwt = new SignJWT(payload).setProtectedHeader({
      alg: 'RS256',
      kid: options.kid ?? KID,
      ...(options.headerType ? { typ: options.headerType } : {}),
    });
    if (options.expiresIn !== null) {
      jwt.setExpirationTime(options.expiresIn ?? '5m');
    }
    return jwt.sign(options.key ?? privateKey);
  };

  return {
    jwksUrl: new URL(`${base}/certs`),
    discoveryUrl: `${base}/.well-known/openid-configuration`,
    keyFetches: () => fetches,
    failWith: (next) => {
      status = next;
    },
    token,
    otherKey: other.privateKey,
    publicJwk,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}
