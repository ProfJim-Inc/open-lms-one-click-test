import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { exportJWK, exportPKCS8, generateKeyPair, jwtVerify, SignJWT, type JWK } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readSigningKey } from '../launch-signing-key.js';

const INLINE = 'CONTEXT_LAUNCH_SIGNING_KEY';
const FILE = 'CONTEXT_LAUNCH_SIGNING_KEY_FILE';

let dir: string;
let pem: string;
let jwk: JWK;
let publicJwk: JWK;

const fileWith = async (name: string, text: string): Promise<string> => {
  const path = join(dir, name);
  await writeFile(path, text);
  return path;
};

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'launch-signing-key-'));
  const pair = await generateKeyPair('ES256', { extractable: true });
  pem = await exportPKCS8(pair.privateKey);
  jwk = await exportJWK(pair.privateKey);
  publicJwk = await exportJWK(pair.publicKey);
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('readSigningKey', () => {
  it.each([
    ['both settings are unset', {}],
    ['both settings are blank', { [INLINE]: ' ', [FILE]: ' ' }],
  ])('is undefined when %s', async (_, env) => {
    expect(await readSigningKey(env)).toBeUndefined();
  });

  it('reads an inline key and hands back only its public fields beside it', async () => {
    const key = await readSigningKey({ [INLINE]: pem });

    expect(key?.publicJwk).toEqual(publicJwk);
    expect(Object.keys(key?.publicJwk ?? {}).sort()).toEqual(['crv', 'kty', 'x', 'y']);
  });

  it.each([
    ['a PEM file', () => fileWith('key.pem', pem)],
    ['a PEM file with blank lines around it', () => fileWith('padded.pem', `\n${pem}\n\n`)],
    ['a JWK file', () => fileWith('key.json', `${JSON.stringify(jwk)}\n`)],
  ])('reads the same key from %s', async (_, file) => {
    const key = await readSigningKey({ [FILE]: await file() });
    expect(key?.publicJwk).toEqual(publicJwk);
  });

  it.each([
    ['inline', () => Promise.resolve({ [INLINE]: pem })],
    ['inline, as a JWK', () => Promise.resolve({ [INLINE]: JSON.stringify(jwk) })],
    ['from a file', async () => ({ [FILE]: await fileWith('fixed.pem', pem) })],
  ])('signs with a key that cannot be exported again: %s', async (_, env) => {
    const key = await readSigningKey(await env());
    const privateKey = key?.privateKey as CryptoKey;

    expect(privateKey.type).toBe('private');
    expect(privateKey.extractable).toBe(false);
    await expect(exportJWK(privateKey)).rejects.toThrow();
    await expect(exportPKCS8(privateKey)).rejects.toThrow();
    const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256' }).sign(privateKey);
    await expect(jwtVerify(token, publicJwk)).resolves.toBeDefined();
  });
});

describe('readSigningKey refuses', () => {
  it('both settings at once, before it reads either', async () => {
    const env = { [INLINE]: pem, [FILE]: join(dir, 'never-read.pem') };
    await expect(readSigningKey(env)).rejects.toThrow(`Set ${INLINE} or ${FILE}, not both`);
  });

  it('a file that cannot be read, naming the setting and not the path', async () => {
    const missing = join(dir, 'missing.pem');

    const err = await readSigningKey({ [FILE]: missing }).catch((e: unknown) => e as Error);

    expect((err as Error).message).toMatch(new RegExp(`^${FILE} `));
    expect((err as Error).message).not.toContain(dir);
    expect((err as Error).cause).toBeUndefined();
  });

  it.each([
    ['an empty file', ''],
    ['a file that holds no key', 'not a key'],
  ])('%s, naming the file setting', async (name, text) => {
    const file = await fileWith(`${name.replaceAll(' ', '-')}.pem`, text);
    await expect(readSigningKey({ [FILE]: file })).rejects.toThrow(new RegExp(`^${FILE} `));
  });

  it('a broken key file without the key in the error', async () => {
    const file = await fileWith('broken.pem', `${pem.slice(0, 60)}${pem.slice(90)}`);

    const err = await readSigningKey({ [FILE]: file }).catch((e: unknown) => e as Error);

    expect(err).toBeInstanceOf(Error);
    expect((err as Error).cause).toBeUndefined();
    expect((err as Error).message).not.toContain(
      pem.split('\n').slice(1, -2).join('').slice(0, 40),
    );
    expect((err as Error).message).not.toContain(jwk.d);
  });

  it('an inline key that is not one, naming the inline setting', async () => {
    await expect(readSigningKey({ [INLINE]: 'not a key' })).rejects.toThrow(
      new RegExp(`^${INLINE} `),
    );
  });
});
