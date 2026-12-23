import { generateKeyPairSync, sign as signBytes } from 'node:crypto';
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { claimedClientId, verifyClientAssertion } from '../assertion.js';

const TOKEN_URL = 'https://lms.example.test/lti/token';
const NOW = new Date('2026-12-22T10:00:00Z');
const SECONDS = NOW.getTime() / 1000;

let toolKey: CryptoKeyPair;
let otherKey: CryptoKeyPair;
let toolKeys: JWTVerifyGetKey;

beforeAll(async () => {
  toolKey = await generateKeyPair('RS256');
  otherKey = await generateKeyPair('RS256');
  toolKeys = createLocalJWKSet({ keys: [{ ...(await exportJWK(toolKey.publicKey)), kid: 'k' }] });
});

const claims = (change: JWTPayload = {}): JWTPayload => ({
  iss: 'client-1',
  sub: 'client-1',
  aud: TOKEN_URL,
  iat: SECONDS,
  exp: SECONDS + 60,
  jti: 'jti-1',
  ...change,
});

async function sign(payload: JWTPayload, key = toolKey.privateKey, alg = 'RS256') {
  return new SignJWT(payload).setProtectedHeader({ alg, kid: 'k' }).sign(key);
}

const verify = (assertion: string, now = NOW) =>
  verifyClientAssertion(assertion, {
    clientId: 'client-1',
    tokenUrl: TOKEN_URL,
    keys: toolKeys,
    now,
  });

describe('verifyClientAssertion', () => {
  it('accepts an assertion of the client for the token address, and gives its jti and last moment', async () => {
    expect(await verify(await sign(claims()))).toEqual({
      ok: true,
      jti: 'jti-1',
      expiresAt: new Date((SECONDS + 120) * 1000),
    });
  });

  it('gives the moment from which the assertion is refused, so a replay record can end there', async () => {
    const assertion = await sign(claims());
    const result = await verify(assertion);
    const end = result.ok ? result.expiresAt.getTime() : 0;
    expect((await verify(assertion, new Date(end - 1000))).ok).toBe(true);
    expect(await verify(assertion, new Date(end))).toEqual({ ok: false, reason: 'expired' });
  });

  it('accepts the token address among several audiences', async () => {
    const result = await verify(await sign(claims({ aud: ['https://other.test', TOKEN_URL] })));
    expect(result.ok).toBe(true);
  });

  it.each([
    ['another issuer', { iss: 'client-2' }, 'bad_claims'],
    ['another subject', { sub: 'client-2' }, 'bad_claims'],
    ['another audience', { aud: 'https://lms.example.test' }, 'bad_claims'],
    ['no jti', { jti: undefined }, 'bad_claims'],
    ['an empty jti', { jti: '' }, 'bad_claims'],
    ['a jti a database cannot store', { jti: 'jti\u0000' }, 'bad_claims'],
    ['a long jti', { jti: 'j'.repeat(256) }, 'bad_claims'],
    ['no expiry', { exp: undefined }, 'bad_claims'],
    ['no issue time', { iat: undefined }, 'bad_claims'],
    ['expired past the leeway', { iat: SECONDS - 200, exp: SECONDS - 61 }, 'expired'],
    [
      'issued in the future past the leeway',
      { iat: SECONDS + 61, exp: SECONDS + 120 },
      'issued_in_future',
    ],
    ['not yet valid past the leeway', { nbf: SECONDS + 61 }, 'bad_claims'],
    ['a lifetime over five minutes', { iat: SECONDS, exp: SECONDS + 301 }, 'lifetime_too_long'],
  ])('refuses %s', async (_name, change, reason) => {
    const result = await verify(await sign(claims(change)));
    expect(result).toEqual({ ok: false, reason });
  });

  it('refuses an algorithm that does not fit the tool key, as a refusal and not a failure', async () => {
    const { privateKey } = await generateKeyPair('ES256');
    expect(await verify(await sign(claims(), privateKey, 'ES256'))).toEqual({
      ok: false,
      reason: 'unknown_key',
    });
  });

  it('refuses a key in the tool’s set that is too short, as a refusal and not a failure', async () => {
    const short = generateKeyPairSync('rsa', { modulusLength: 1024 });
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const signed = `${part({ alg: 'RS256', kid: 'short' })}.${part(claims())}`;
    const signature = signBytes('sha256', Buffer.from(signed), short.privateKey);
    const result = await verifyClientAssertion(`${signed}.${signature.toString('base64url')}`, {
      clientId: 'client-1',
      tokenUrl: TOKEN_URL,
      keys: createLocalJWKSet({
        keys: [{ ...short.publicKey.export({ format: 'jwk' }), kty: 'RSA', kid: 'short' }],
      }),
      now: NOW,
    });
    expect(result).toEqual({ ok: false, reason: 'unfit_key' });
  });

  it('allows a minute of clock difference either way', async () => {
    const late = await sign(claims({ iat: SECONDS - 100, exp: SECONDS - 59 }));
    const early = await sign(claims({ iat: SECONDS + 59, exp: SECONDS + 120 }));
    expect((await verify(late)).ok).toBe(true);
    expect((await verify(early)).ok).toBe(true);
  });

  it('refuses a signature made with another key', async () => {
    const result = await verify(await sign(claims(), otherKey.privateKey));
    expect(result).toEqual({ ok: false, reason: 'bad_signature' });
  });

  it('refuses a shared-secret signature and an unsigned token', async () => {
    const secret = new TextEncoder().encode('a-shared-secret-of-thirty-two-bytes!');
    const hmac = await new SignJWT(claims()).setProtectedHeader({ alg: 'HS256' }).sign(secret);
    expect(await verify(hmac)).toMatchObject({ ok: false, reason: 'bad_algorithm' });
    const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
    const body = Buffer.from(JSON.stringify(claims())).toString('base64url');
    expect(await verify(`${header}.${body}.`)).toEqual({ ok: false, reason: 'bad_algorithm' });
  });

  it('refuses what is not a token at all', async () => {
    expect(await verify('not-a-token')).toEqual({ ok: false, reason: 'malformed' });
  });

  it('passes on a failure to fetch keys, which is not the tool getting it wrong', async () => {
    const assertion = await sign(claims());
    const failing = () => Promise.reject(new TypeError('fetch failed'));
    await expect(
      verifyClientAssertion(assertion, {
        clientId: 'client-1',
        tokenUrl: TOKEN_URL,
        keys: failing,
        now: NOW,
      }),
    ).rejects.toThrow('fetch failed');
  });
});

describe('claimedClientId', () => {
  it('reads the issuer without trusting it, to find the key to check it with', async () => {
    expect(claimedClientId(await sign(claims()))).toBe('client-1');
  });

  it('gives nothing for a token without a string issuer, or no token', async () => {
    expect(claimedClientId(await sign(claims({ iss: undefined })))).toBeUndefined();
    expect(claimedClientId('x.y')).toBeUndefined();
    expect(claimedClientId('')).toBeUndefined();
  });
});
