import { exportJWK, generateKeyPair, type JWK } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { AddressNotAllowed } from '../tool-address.js';
import { checkTool } from '../tool-check.js';
import { type Fetch } from '../tool-fetch.js';

const LOGIN = 'https://tool.example.test/login';
const KEYS = 'https://tool.example.test/jwks';
const tool = { loginUrl: LOGIN, jwksUrl: KEYS, publicJwk: null };

let publicJwk: JWK;
let privateJwk: JWK;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256', { extractable: true });
  publicJwk = await exportJWK(pair.publicKey);
  privateJwk = await exportJWK(pair.privateKey);
});

type Answer = () => Response;
const page = (status: number, body: string | null = null) => new Response(body, { status });
const keySet = (keys: unknown) => page(200, JSON.stringify({ keys }));

/** The tool, answering at its two addresses. */
const serving =
  (login: Answer, keys: Answer): Fetch =>
  (url) =>
    Promise.resolve().then(String(url) === LOGIN ? login : keys);

const fail = (error: Error): Answer => {
  return () => {
    throw error;
  };
};

describe('testing the login address', () => {
  it.each([
    [200, 'answers'],
    [302, 'answers'],
    [400, 'answers'],
    [500, 'answers'],
    [404, 'not_found'],
    [410, 'not_found'],
  ])('reads an answer of %i as %s', async (status, login) => {
    const check = await checkTool(
      tool,
      serving(
        () => page(status),
        () => keySet([publicJwk]),
      ),
    );
    expect(check).toEqual({ login, key: 'usable' });
  });
});

describe('testing the key address', () => {
  const keyOf = async (keys: Answer) =>
    (
      await checkTool(
        tool,
        serving(() => page(200), keys),
      )
    ).key;

  it('finds a key among others', async () => {
    expect(await keyOf(() => keySet([{ kty: 'oct' }, publicJwk]))).toBe('usable');
  });

  it.each<[string, () => unknown]>([
    ['no keys', () => []],
    ['a list inside a list', () => ({ keys: [] })],
    ['a key only for encrypting', () => [{ ...publicJwk, use: 'enc' }]],
    ['a private key', () => [privateJwk]],
    ['nothing that is a key', () => [null, 1, 'key']],
  ])('finds none in %s', async (_what, keys) => {
    expect(await keyOf(() => keySet(keys()))).toBe('no_usable_key');
  });

  it('finds none in a page, in an error or behind a redirect', async () => {
    expect(await keyOf(() => page(200, '<p>Sign in</p>'))).toBe('no_usable_key');
    expect(await keyOf(() => page(200, 'null'))).toBe('no_usable_key');
    expect(await keyOf(() => page(500))).toBe('no_usable_key');
    expect(await keyOf(() => page(302))).toBe('no_usable_key');
  });

  it('asks for no key set where the key was pasted', async () => {
    const pasted = { loginUrl: LOGIN, jwksUrl: null, publicJwk: {} };
    const check = await checkTool(
      pasted,
      serving(() => page(200), fail(new Error('asked'))),
    );
    expect(check.key).toBe('pasted');
  });
});

describe('a call that fails', () => {
  it('says only that nothing answered, whatever the reason was', async () => {
    const refused = fail(new Error('connect ECONNREFUSED 10.0.0.5:443'));
    expect(await checkTool(tool, serving(refused, refused))).toEqual({
      login: 'unreachable',
      key: 'unreachable',
    });
  });

  it('says when the address is one the server does not call', async () => {
    const own = fail(new AddressNotAllowed());
    expect(await checkTool(tool, serving(own, own))).toEqual({
      login: 'not_allowed',
      key: 'not_allowed',
    });
  });

  it('never follows a redirect and does not wait for ever', async () => {
    const seen: RequestInit[] = [];
    await checkTool(tool, (_url, init) => {
      seen.push(init ?? {});
      return Promise.resolve(page(302));
    });
    expect(seen).toHaveLength(2);
    expect(seen.every(({ redirect, signal }) => redirect === 'manual' && signal)).toBe(true);
  });
});
