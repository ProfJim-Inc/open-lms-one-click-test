import { exportJWK, generateKeyPair, type JWK } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { launchKeySet, previousLaunchKeys, type PublicLaunchKey } from '../launch-public-keys.js';

const VAR = 'CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS';
const NAMED = new RegExp(VAR);

let old: JWK;
let older: JWK;
let privateJwk: JWK;
let p384: JWK;

beforeAll(async () => {
  const publicOf = async (alg: string, kid: string): Promise<JWK> => {
    const pair = await generateKeyPair(alg, { extractable: true });
    return { ...(await exportJWK(pair.publicKey)), kid };
  };
  old = await publicOf('ES256', 'lms-2026-06');
  older = await publicOf('ES256', 'lms-2025-12');
  p384 = await publicOf('ES384', 'lms-p384');
  const pair = await generateKeyPair('ES256', { extractable: true });
  privateJwk = { ...(await exportJWK(pair.privateKey)), kid: 'lms-private' };
});

const read = (value: unknown) =>
  previousLaunchKeys({ [VAR]: typeof value === 'string' ? value : JSON.stringify(value) });

const published = (jwk: JWK) => ({ ...jwk, alg: 'ES256', use: 'sig' }) as PublicLaunchKey;

describe('previousLaunchKeys', () => {
  it.each([
    ['unset', {}],
    ['blank', { [VAR]: '  ' }],
    ['an empty list', { [VAR]: '[]' }],
  ])('is empty when the setting is %s', async (_, env) => {
    expect(await previousLaunchKeys(env)).toEqual([]);
  });

  it('reads public keys in the order given, as the key set serves them', async () => {
    expect(await read([old, older])).toEqual([published(old), published(older)]);
  });

  it('takes an entry copied from the key set, alg and use included', async () => {
    expect(await read([published(old)])).toEqual([published(old)]);
  });

  it('keeps the key id exactly as written, and drops fields the key set never serves', async () => {
    const [key] = await read([{ ...old, kid: ' lms 2026/06 ', key_ops: ['verify'], ext: true }]);
    expect(key).toEqual({ ...published(old), kid: ' lms 2026/06 ' });
  });
});

describe('previousLaunchKeys refuses', () => {
  it.each<[string, () => unknown]>([
    ['text that is not JSON', () => '[{ "kty": '],
    ['a single key outside a list', () => old],
    ['a whole key set instead of its keys', () => ({ keys: [old] })],
    ['an entry that is not an object', () => ['lms-2026-06']],
    ['a key without a key id', () => [{ ...old, kid: undefined }]],
    ['a key with a blank key id', () => [{ ...old, kid: '  ' }]],
    ['a key on another curve', () => [p384]],
    ['a key of another type', () => [{ kty: 'oct', k: 'AAAA', kid: 'lms-oct' }]],
    ['a key for another algorithm', () => [{ ...old, alg: 'ES384' }]],
    ['a key meant for encryption', () => [{ ...old, use: 'enc' }]],
    ['a key without one coordinate', () => [{ ...old, y: undefined }]],
    ['a point that is not on the curve', () => [{ ...old, y: older.y }]],
    ['one bad key after a good one', () => [old, { ...older, crv: 'P-384' }]],
  ])('%s, naming the setting', async (_, value) => {
    await expect(read(value())).rejects.toThrow(NAMED);
  });

  it('a private key, without quoting it', async () => {
    const err = await read([old, privateJwk]).catch((e: unknown) => e as Error);

    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS: key 2 .*private/);
    expect((err as Error).message).not.toContain(privateJwk.d);
    expect((err as Error).stack).not.toContain(privateJwk.d);
    expect((err as Error).cause).toBeUndefined();
  });

  it('a bad key by its place in the list, never by its value', async () => {
    const err = await read([old, { ...older, crv: 'P-384' }]).catch((e: unknown) => e as Error);

    expect((err as Error).message).toContain('key 2');
    expect((err as Error).message).not.toContain(older.x);
    expect((err as Error).cause).toBeUndefined();
  });
});

describe('launchKeySet', () => {
  const current = (): PublicLaunchKey => ({ ...published(older), kid: 'lms-2026-12' });

  it('holds only the key that signs when there are no previous keys', () => {
    expect(launchKeySet(current(), [])).toEqual({ keys: [current()] });
  });

  it('lists the key that signs first, then the previous keys', () => {
    const set = launchKeySet(current(), [published(old)]);
    expect(set.keys.map((key) => key.kid)).toEqual(['lms-2026-12', 'lms-2026-06']);
  });

  it('serves the same key under an older id too, for packets signed before the id changed', () => {
    const set = launchKeySet(current(), [published(older)]);
    expect(set.keys.map((key) => key.kid)).toEqual(['lms-2026-12', 'lms-2025-12']);
  });

  it.each<[string, () => PublicLaunchKey[]]>([
    ['the key that signs', () => [{ ...published(old), kid: 'lms-2026-12' }]],
    ['another previous key', () => [published(old), { ...published(older), kid: 'lms-2026-06' }]],
  ])('refuses a different key under the id of %s', (_, previous) => {
    expect(() => launchKeySet(current(), previous())).toThrow(NAMED);
  });

  it.each<[string, () => PublicLaunchKey[]]>([
    ['the key that signs listed again', () => [current()]],
    ['a previous key listed twice', () => [published(old), published(old)]],
  ])('publishes each key id once: %s', (_, previous) => {
    const ids = launchKeySet(current(), previous()).keys.map((key) => key.kid);
    expect(ids).toEqual([...new Set(ids)]);
  });
});
