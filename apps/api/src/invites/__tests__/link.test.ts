import { describe, expect, it } from 'vitest';
import { hashOf, inviteUrl, newLinkSecret } from '../link.js';

describe('newLinkSecret', () => {
  it('makes 32 random bytes, written so they fit a web address', () => {
    const { value } = newLinkSecret();

    expect(value).toMatch(/^[\w-]{43}$/);
    expect(Buffer.from(value, 'base64url')).toHaveLength(32);
  });

  it('never makes the same one twice', () => {
    const made = new Set(Array.from({ length: 200 }, () => newLinkSecret().value));

    expect(made.size).toBe(200);
  });

  it('gives the hash the table keeps: SHA-256, in hex', () => {
    const { value, hash } = newLinkSecret();

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashOf(value));
    expect(hash).not.toContain(value);
  });
});

describe('hashOf', () => {
  it('is the same for the same value and different for another', () => {
    expect(hashOf('a')).toBe(hashOf('a'));
    expect(hashOf('a')).not.toBe(hashOf('b'));
    expect(hashOf('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('inviteUrl', () => {
  it('is the page of the web app that answers an invite', () => {
    const secret = newLinkSecret();

    expect(inviteUrl('https://lms.test', secret)).toBe(`https://lms.test/invite/${secret.value}`);
  });
});
