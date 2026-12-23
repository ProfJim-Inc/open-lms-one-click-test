import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { calculateJwkThumbprint, exportJWK, exportPKCS8, generateKeyPair } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadLaunchKey, startLaunchSigning } from '../launch-keys.js';

const ISSUER = 'https://lms.example.test';

let pem: string;
let jwk: string;
let privateD: string;
let p384Pem: string;
let publicOnlyJwk: string;
let thumbprint: string;
let otherPem: string;
let previous: Record<string, unknown>;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256', { extractable: true });
  pem = await exportPKCS8(pair.privateKey);
  const privateJwk = await exportJWK(pair.privateKey);
  privateD = privateJwk.d ?? '';
  jwk = JSON.stringify(privateJwk);
  const publicJwk = await exportJWK(pair.publicKey);
  publicOnlyJwk = JSON.stringify(publicJwk);
  thumbprint = await calculateJwkThumbprint(publicJwk);
  const other = await generateKeyPair('ES256', { extractable: true });
  otherPem = await exportPKCS8(other.privateKey);
  previous = { ...(await exportJWK(other.publicKey)), kid: 'lms-2026-06' };
  const p384 = await generateKeyPair('ES384', { extractable: true });
  p384Pem = await exportPKCS8(p384.privateKey);
});

const envWith = (key: string, more: Record<string, string> = {}) => ({
  CONTEXT_LAUNCH_SIGNING_KEY: key,
  CONTEXT_LAUNCH_KEY_ID: 'lms-2026-12',
  LMS_PUBLIC_URL: ISSUER,
  ...more,
});

// The middle of a PEM is the key itself; no slice of it may reach a message.
const pemBody = () => pem.split('\n').slice(1, -2).join('');

describe('loadLaunchKey', () => {
  it.each([
    ['unset', {}],
    ['empty', { CONTEXT_LAUNCH_SIGNING_KEY: '  ' }],
  ])('turns signing off when the key is %s, without needing the public address', async (_, env) => {
    expect(await loadLaunchKey(env)).toBeUndefined();
  });

  it('reads a PKCS#8 PEM key, with the id and issuer it is given', async () => {
    const key = await loadLaunchKey(envWith(pem));

    expect(key?.keyId).toBe(`lms-2026-12.${thumbprint}`);
    expect(key?.issuer).toBe(ISSUER);
    expect(key?.privateKey.type).toBe('private');
  });

  it('gives a new key a new id, even under the same configured id', async () => {
    const before = await loadLaunchKey(envWith(pem));
    const after = await loadLaunchKey(envWith(otherPem));

    expect(after?.keyId).toMatch(/^lms-2026-12\./);
    expect(after?.keyId).not.toBe(before?.keyId);
    expect(after?.publicKeys.keys[0]?.kid).toBe(after?.keyId);
  });

  it('reads the key from a file, as it reads it inline', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'launch-key-'));
    const file = join(dir, 'key.pem');
    await writeFile(file, pem);

    const key = await loadLaunchKey(envWith('', { CONTEXT_LAUNCH_SIGNING_KEY_FILE: file }));

    expect(key?.publicKeys).toEqual((await loadLaunchKey(envWith(pem)))?.publicKeys);
    await rm(dir, { recursive: true });
  });

  it('keeps the private key where it cannot be exported again', async () => {
    const key = await loadLaunchKey(envWith(pem));

    expect(key?.privateKey.extractable).toBe(false);
    await expect(exportJWK(key?.privateKey as CryptoKey)).rejects.toThrow();
  });

  it('reads the same key given as a JWK', async () => {
    const fromPem = await loadLaunchKey(envWith(pem));
    const fromJwk = await loadLaunchKey(envWith(jwk));

    expect(fromJwk?.publicKeys).toEqual(fromPem?.publicKeys);
  });

  it('publishes only the public fields of the key', async () => {
    const key = await loadLaunchKey(envWith(pem));

    expect(key?.publicKeys.keys).toHaveLength(1);
    const [published] = key?.publicKeys.keys ?? [];
    expect(Object.keys(published ?? {}).sort()).toEqual(
      ['alg', 'crv', 'kid', 'kty', 'use', 'x', 'y'].sort(),
    );
    expect(published).toMatchObject({
      kty: 'EC',
      crv: 'P-256',
      kid: key?.keyId,
      alg: 'ES256',
      use: 'sig',
    });
    expect(JSON.stringify(key?.publicKeys)).not.toContain(privateD);
  });

  it('names the key by its thumbprint when no id is set', async () => {
    const env = envWith(pem, { CONTEXT_LAUNCH_KEY_ID: '' });

    const key = await loadLaunchKey(env);

    const [published] = key?.publicKeys.keys ?? [];
    const { kty, crv, x, y } = published ?? {};
    expect(key?.keyId).toBe(await calculateJwkThumbprint({ kty, crv, x, y }));
    expect(published?.kid).toBe(key?.keyId);
  });

  it('drops a trailing slash from the issuer, as the contract asks', async () => {
    const key = await loadLaunchKey(envWith(pem, { LMS_PUBLIC_URL: `${ISSUER}/` }));
    expect(key?.issuer).toBe(ISSUER);
  });

  it.each(['http://localhost:4000', 'http://127.0.0.1:4000', 'http://[::1]:4000'])(
    'signs over plain http on this machine only: %s',
    async (local) => {
      const key = await loadLaunchKey(envWith(pem, { LMS_PUBLIC_URL: local }));
      expect(key?.issuer).toBe(local);
    },
  );
});

describe('loadLaunchKey with previous public keys', () => {
  const withPrevious = (...keys: unknown[]) =>
    envWith(pem, { CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS: JSON.stringify(keys) });

  it('publishes them after the key that signs, for verify only', async () => {
    const key = await loadLaunchKey(withPrevious(previous));

    expect(key?.publicKeys.keys.map((k) => k.kid)).toEqual([key?.keyId, 'lms-2026-06']);
    expect(key?.publicKeys.keys[1]).toEqual({ ...previous, alg: 'ES256', use: 'sig' });
  });

  it('still signs with the current key only', async () => {
    const key = await loadLaunchKey(withPrevious(previous));
    const alone = await loadLaunchKey(envWith(pem));

    expect(key?.keyId).toBe(alone?.keyId);
    expect(key?.publicKeys.keys[0]).toEqual(alone?.publicKeys.keys[0]);
  });

  it('refuses a previous key that reuses the id of the key that signs', async () => {
    const reused = { ...previous, kid: `lms-2026-12.${thumbprint}` };
    await expect(loadLaunchKey(withPrevious(reused))).rejects.toThrow(
      /CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS/,
    );
  });

  it('refuses a private key among them, without the key in the error', async () => {
    const err = await loadLaunchKey(withPrevious(JSON.parse(jwk))).catch(
      (e: unknown) => e as Error,
    );

    expect(err?.message).toMatch(/CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS/);
    expect(err?.message).not.toContain(privateD);
    expect(err?.cause).toBeUndefined();
  });
});

describe('loadLaunchKey refuses', () => {
  it.each([
    ['text that is not a key', () => envWith('not a key'), /CONTEXT_LAUNCH_SIGNING_KEY/],
    ['a JWK that is not JSON', () => envWith('{ "kty": '), /CONTEXT_LAUNCH_SIGNING_KEY/],
    ['a key on another curve', () => envWith(p384Pem), /CONTEXT_LAUNCH_SIGNING_KEY/],
    ['a public key only', () => envWith(publicOnlyJwk), /CONTEXT_LAUNCH_SIGNING_KEY/],
    ['a key without LMS_PUBLIC_URL', () => envWith(pem, { LMS_PUBLIC_URL: '' }), /LMS_PUBLIC_URL/],
    [
      'an issuer that is not a web address',
      () => envWith(pem, { LMS_PUBLIC_URL: 'ftp://lms.example.test' }),
      /LMS_PUBLIC_URL/,
    ],
    [
      'an issuer over plain http that is not this machine',
      () => envWith(pem, { LMS_PUBLIC_URL: 'http://lms.example.test' }),
      /LMS_PUBLIC_URL/,
    ],
    [
      'a key set both inline and as a file',
      () => envWith(pem, { CONTEXT_LAUNCH_SIGNING_KEY_FILE: '/run/secrets/launch-key' }),
      /CONTEXT_LAUNCH_SIGNING_KEY_FILE/,
    ],
    [
      'an issuer with a query',
      () => envWith(pem, { LMS_PUBLIC_URL: `${ISSUER}/?tenant=a` }),
      /LMS_PUBLIC_URL/,
    ],
  ])('%s, naming the setting', async (_, env, named) => {
    await expect(loadLaunchKey(env())).rejects.toThrow(named);
  });

  it.each([
    ['a broken PEM', () => `${pem.slice(0, 60)}${pem.slice(90)}`],
    ['a JWK on another curve', () => jwk.replace('"P-256"', '"P-384"')],
  ])('%s without the key in the error', async (_, broken) => {
    const err = await loadLaunchKey(envWith(broken())).catch((e: unknown) => e as Error);

    expect(err).toBeInstanceOf(Error);
    expect(err?.cause).toBeUndefined();
    expect(err?.message).not.toContain(privateD);
    expect(err?.message).not.toContain(pemBody().slice(0, 40));
    expect(err?.stack).not.toContain(privateD);
  });
});

describe('startLaunchSigning', () => {
  it('hands back the key and logs nothing when the key is good', async () => {
    const logError = vi.fn();

    const signing = await startLaunchSigning(envWith(pem), logError);

    expect(signing.broken).toBe(false);
    expect(signing.key?.keyId).toBe(`lms-2026-12.${thumbprint}`);
    expect(logError).not.toHaveBeenCalled();
  });

  it('is off, not broken, and logs nothing when no key is set', async () => {
    const logError = vi.fn();

    expect(await startLaunchSigning({}, logError)).toEqual({ key: undefined, broken: false });
    expect(logError).not.toHaveBeenCalled();
  });

  it('keeps running with signing off when the key is bad, in one line that names the setting', async () => {
    const logError = vi.fn();

    const signing = await startLaunchSigning(envWith(p384Pem), logError);

    expect(signing).toEqual({ broken: true });
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(
      'CONTEXT_LAUNCH_SIGNING_KEY is not an ES256 (P-256) private key, as PKCS#8 PEM or JWK. ' +
        'Coach and roleplay launches are not signed until then.',
    );
  });

  it.each([
    ['a bad previous key', () => ({ CONTEXT_LAUNCH_PREVIOUS_PUBLIC_KEYS: `[${jwk}]` })],
    ['an issuer over plain http', () => ({ LMS_PUBLIC_URL: 'http://lms.example.test' })],
  ])('is broken by %s, without the key in the line', async (_, more) => {
    const logError = vi.fn();

    const signing = await startLaunchSigning(envWith(pem, more()), logError);

    expect(signing).toEqual({ broken: true });
    expect(JSON.stringify(logError.mock.calls)).not.toContain(privateD);
  });
});
