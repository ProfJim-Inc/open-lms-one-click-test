import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { secretBox } from '../secret-box.js';

const owner = { organisationId: crypto.randomUUID(), provider: 'hubspot' };
const key = randomBytes(32);
const box = secretBox(key);
const secret = `fake-${crypto.randomUUID()}`;

describe('the secret box', () => {
  it('opens what it sealed, and never seals the same way twice', () => {
    const one = box.seal(secret, owner);
    const two = box.seal(secret, owner);
    expect(one.sealedKey).not.toBe(two.sealedKey);
    expect(Buffer.from(one.sealedKey, 'base64url').includes(secret)).toBe(false);
    expect(box.open(one, owner)).toBe(secret);
  });

  it('does not open a secret moved to another organisation or provider', () => {
    const sealed = box.seal(secret, owner);
    expect(box.open(sealed, { ...owner, organisationId: crypto.randomUUID() })).toBeUndefined();
    expect(box.open(sealed, { ...owner, provider: 'other' })).toBeUndefined();
    expect(box.open(sealed, { ...owner, sentTo: 'https://other.test' })).toBeUndefined();
  });

  it('does not open a secret that was changed, cut short or sealed with a key it lacks', () => {
    const sealed = box.seal(secret, owner);
    const bytes = Buffer.from(sealed.sealedKey, 'base64url');
    bytes[bytes.length - 1] ^= 1;
    expect(box.open({ ...sealed, sealedKey: bytes.toString('base64url') }, owner)).toBeUndefined();
    expect(box.open({ ...sealed, sealedKey: 'AAAA' }, owner)).toBeUndefined();
    expect(secretBox(randomBytes(32)).open(sealed, owner)).toBeUndefined();
  });

  it('opens with the previous key while the install changes keys, and says it is old', () => {
    const old = box.seal(secret, owner);
    const changing = secretBox(randomBytes(32), key);
    expect(changing.open(old, owner)).toBe(secret);
    expect(changing.isOld(old)).toBe(true);
    expect(changing.isOld(changing.seal(secret, owner))).toBe(false);
  });
});
