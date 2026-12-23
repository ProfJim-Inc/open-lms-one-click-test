// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { scimAddress } from '../scim-address';

describe('the address a directory sends its changes to', () => {
  it('is the one the install was given, without a slash at the end', () => {
    expect(scimAddress({ SCIM_BASE_URL: ' https://lms.example.org/api/scim/v2/ ' })).toBe(
      'https://lms.example.org/api/scim/v2',
    );
  });

  it('is not known when the install was given none', () => {
    expect(scimAddress({})).toBeNull();
    expect(scimAddress({ SCIM_BASE_URL: '  ' })).toBeNull();
  });

  it.each([
    ['not an address', 'lms.example.org/scim/v2'],
    ['not http', 'ftp://lms.example.org/scim/v2'],
    ['holds a password', 'https://sync:secret@lms.example.org/scim/v2'],
    ['holds a query', 'https://lms.example.org/scim/v2?token=secret'],
    ['holds a fragment', 'https://lms.example.org/scim/v2#users'],
    ['does not end in /scim/v2', 'https://lms.example.org/scim'],
  ])('is not shown when it %s', (_why, value) => {
    expect(scimAddress({ SCIM_BASE_URL: value })).toBeNull();
  });
});
