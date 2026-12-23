import { generateKeyPairSync } from 'node:crypto';
import { exportJWK, exportPKCS8, exportSPKI, generateKeyPair, jwtVerify, SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { pastedKeySet, readToolPublicKey } from '../tool-key.js';

const pair = (alg: string) => generateKeyPair(alg, { extractable: true });

describe('readToolPublicKey', () => {
  it('reads an RSA public key in PEM into its public JWK', async () => {
    const { publicKey } = await pair('RS256');
    const jwk = await exportJWK(publicKey);
    expect(await readToolPublicKey(await exportSPKI(publicKey))).toEqual({
      ok: true,
      jwk: { kty: 'RSA', n: jwk.n, e: jwk.e },
    });
  });

  it('reads an EC public key, and a JWK, keeping its kid and alg', async () => {
    const { publicKey } = await pair('ES256');
    const jwk = await exportJWK(publicKey);
    const pasted = JSON.stringify({ ...jwk, kid: 'tool-1', alg: 'ES256', use: 'sig', x5c: ['x'] });
    expect(await readToolPublicKey(pasted)).toEqual({
      ok: true,
      jwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, kid: 'tool-1', alg: 'ES256' },
    });
  });

  it('refuses a private key, in either form, without repeating it', async () => {
    const { privateKey } = await pair('RS256');
    const pem = await exportPKCS8(privateKey);
    const jwk = JSON.stringify(await exportJWK(privateKey));
    for (const pasted of [pem, jwk]) {
      const result = await readToolPublicKey(pasted);
      expect(result).toEqual({ ok: false, reason: 'private_key' });
    }
  });

  it('refuses an EC private key given as a JWK', async () => {
    const { privateKey } = await pair('ES256');
    const jwk = JSON.stringify(await exportJWK(privateKey));
    expect(await readToolPublicKey(jwk)).toEqual({ ok: false, reason: 'private_key' });
  });

  it('refuses a P-521 key, which tools are not asked to use', async () => {
    const { publicKey } = await pair('ES512');
    const jwk = JSON.stringify(await exportJWK(publicKey));
    expect(await readToolPublicKey(jwk)).toEqual({ ok: false, reason: 'unsupported' });
  });

  it('refuses a point that is not on the curve', async () => {
    const { publicKey } = await pair('ES256');
    const jwk = await exportJWK(publicKey);
    const moved = JSON.stringify({ ...jwk, y: jwk.x });
    expect(await readToolPublicKey(moved)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('drops an alg that does not fit the key, so the key set still matches', async () => {
    const { publicKey } = await pair('ES256');
    const jwk = await exportJWK(publicKey);
    for (const alg of ['HS256', 'ES384', 'RS256']) {
      const result = await readToolPublicKey(JSON.stringify({ ...jwk, alg }));
      expect(result.ok && result.jwk).not.toHaveProperty('alg');
    }
    const { publicKey: rsa } = await pair('RS256');
    const rsaJwk = await exportJWK(rsa);
    for (const alg of ['ES256', 'HS256']) {
      const dropped = await readToolPublicKey(JSON.stringify({ ...rsaJwk, alg }));
      expect(dropped.ok && dropped.jwk).not.toHaveProperty('alg');
    }
    const kept = await readToolPublicKey(JSON.stringify({ ...rsaJwk, alg: 'PS256' }));
    expect(kept.ok && kept.jwk.alg).toBe('PS256');
  });

  it('refuses an RSA key whose exponent is not 65537', async () => {
    const { publicKey } = await pair('RS256');
    const jwk = await exportJWK(publicKey);
    for (const e of ['AQ', 'Aw']) {
      expect(await readToolPublicKey(JSON.stringify({ ...jwk, e }))).toEqual({
        ok: false,
        reason: 'too_weak',
      });
    }
  });

  it('counts the bits of a modulus without its leading zero bytes', async () => {
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 1024 });
    const jwk = publicKey.export({ format: 'jwk' });
    const padded = Buffer.concat([Buffer.alloc(200), Buffer.from(jwk.n as string, 'base64url')]);
    const pasted = JSON.stringify({ ...jwk, n: padded.toString('base64url') });
    expect(await readToolPublicKey(pasted)).toEqual({ ok: false, reason: 'too_weak' });
  });

  it('refuses an RSA key under 2048 bits', async () => {
    // jose will not make a key this small, so node makes it.
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 1024 });
    const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    expect(await readToolPublicKey(pem)).toEqual({
      ok: false,
      reason: 'too_weak',
    });
  });

  it.each([
    ['a shared secret', JSON.stringify({ kty: 'oct', k: 'c2VjcmV0' })],
    ['an unknown curve', JSON.stringify({ kty: 'EC', crv: 'P-521', x: 'a', y: 'b' })],
    ['broken JSON', '{"kty":'],
    ['text', 'hello'],
    ['a certificate', '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----'],
    ['an RSA JWK without its modulus', JSON.stringify({ kty: 'RSA', e: 'AQAB' })],
  ])('refuses %s', async (_name, pasted) => {
    expect(await readToolPublicKey(pasted)).toMatchObject({ ok: false });
  });
});

describe('pastedKeySet', () => {
  it('checks a token against the pasted key whatever kid its header names', async () => {
    const { privateKey, publicKey } = await pair('RS256');
    const read = await readToolPublicKey(await exportSPKI(publicKey));
    if (!read.ok) {
      throw new Error('the key did not read');
    }
    const token = await new SignJWT({ sub: 'x' })
      .setProtectedHeader({ alg: 'RS256', kid: 'the-tool-kid' })
      .sign(privateKey);
    const { payload } = await jwtVerify(token, pastedKeySet({ ...read.jwk, kid: 'other' }));
    expect(payload.sub).toBe('x');
  });

  it('refuses a token whose algorithm does not fit the key', async () => {
    const { publicKey } = await pair('RS256');
    const { privateKey: ecKey } = await pair('ES256');
    const read = await readToolPublicKey(await exportSPKI(publicKey));
    if (!read.ok) {
      throw new Error('the key did not read');
    }
    const token = await new SignJWT({}).setProtectedHeader({ alg: 'ES256' }).sign(ecKey);
    await expect(jwtVerify(token, pastedKeySet(read.jwk))).rejects.toThrow(/no applicable key/);
  });
});
