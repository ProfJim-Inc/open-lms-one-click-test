import { describe, expect, it } from 'vitest';
import { scimBaseUrl } from '../settings.js';

describe('SCIM_BASE_URL', () => {
  it('leaves the address to the request when unset or empty in Compose', () => {
    expect(scimBaseUrl({})).toBeUndefined();
    expect(scimBaseUrl({ SCIM_BASE_URL: '' })).toBeUndefined();
  });

  it.each([
    ['https://lms.example.test/scim/v2', 'https://lms.example.test/scim/v2'],
    ['http://localhost:4000/scim/v2/', 'http://localhost:4000/scim/v2'],
    ['https://lms.example.test/apps/learn/scim/v2/', 'https://lms.example.test/apps/learn/scim/v2'],
  ])('keeps the public origin and proxy prefix of %s', (address, expected) => {
    expect(scimBaseUrl({ SCIM_BASE_URL: address })).toBe(expected);
  });

  it.each([
    '/scim/v2',
    'https:lms.example.test/scim/v2',
    'ftp://lms.example.test/scim/v2',
    'https://lms.example.test',
    'https://lms.example.test/notscim/v2',
    'https://lms.example.test/scim/v2/Users',
    'https://user@lms.example.test/scim/v2',
    'https://user:secret@lms.example.test/scim/v2',
    'https://lms.example.test/scim/v2?key=secret',
    'https://lms.example.test/scim/v2#secret',
    'https://lms.example.test/scim/v2?',
    'https://lms.example.test/scim/v2#',
    'https://lms.example.test:secret/scim/v2',
  ])('rejects %s without putting any part of it in the error', (address) => {
    expect(() => scimBaseUrl({ SCIM_BASE_URL: address })).toThrow(
      new Error(
        'SCIM_BASE_URL must be an HTTP(S) address ending in /scim/v2 without credentials, query or fragment',
      ),
    );
  });
});
