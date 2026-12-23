import { describe, expect, it } from 'vitest';
import { accountSettings } from '../settings.js';

const SET = {
  SIGN_IN_ACCOUNTS_URL: 'http://keycloak:8080',
  SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts',
  SIGN_IN_ACCOUNTS_CLIENT_SECRET: 'a-client-secret',
  SIGN_IN_ACCOUNTS_REALM: 'school',
};
const without = (...names: (keyof typeof SET)[]) =>
  Object.fromEntries(Object.entries(SET).filter(([name]) => !names.includes(name as never)));

describe('accountSettings', () => {
  it('is off, with nothing missing, when no setting is given', () => {
    expect(accountSettings({})).toEqual({ on: false, missing: [] });
    expect(accountSettings({ OIDC_ISSUER: 'https://id.example.org/realms/lms' })).toEqual({
      on: false,
      missing: [],
    });
  });

  it('reads the four settings', () => {
    expect(accountSettings(SET)).toEqual({
      on: true,
      settings: {
        baseUrl: 'http://keycloak:8080',
        realm: 'school',
        clientId: 'lms-accounts',
        clientSecret: 'a-client-secret',
        adminRole: 'lms-admin',
      },
    });
  });

  it('takes another name for the role that makes the sign-in server ask for a code', () => {
    const read = accountSettings({ ...SET, SIGN_IN_ACCOUNTS_ADMIN_ROLE: ' staff-admin ' });

    expect(read).toMatchObject({ on: true, settings: { adminRole: 'staff-admin' } });
  });

  it('keeps the usual role name when the setting is empty', () => {
    const read = accountSettings({ ...SET, SIGN_IN_ACCOUNTS_ADMIN_ROLE: '  ' });

    expect(read).toMatchObject({ on: true, settings: { adminRole: 'lms-admin' } });
  });

  it('is off and names what is missing when only the role name is given', () => {
    expect(accountSettings({ SIGN_IN_ACCOUNTS_ADMIN_ROLE: 'staff-admin' })).toEqual({
      on: false,
      missing: [
        'SIGN_IN_ACCOUNTS_URL',
        'SIGN_IN_ACCOUNTS_CLIENT_ID',
        'SIGN_IN_ACCOUNTS_CLIENT_SECRET',
        'SIGN_IN_ACCOUNTS_REALM',
      ],
    });
  });

  it.each([
    ['SIGN_IN_ACCOUNTS_URL'],
    ['SIGN_IN_ACCOUNTS_CLIENT_ID'],
    ['SIGN_IN_ACCOUNTS_CLIENT_SECRET'],
  ] as const)('is off and names %s when only that one is missing', (name) => {
    expect(accountSettings(without(name))).toEqual({ on: false, missing: [name] });
  });

  it('counts a setting of only space as not set', () => {
    expect(accountSettings({ ...SET, SIGN_IN_ACCOUNTS_CLIENT_ID: '  ' })).toEqual({
      on: false,
      missing: ['SIGN_IN_ACCOUNTS_CLIENT_ID'],
    });
    expect(accountSettings({ SIGN_IN_ACCOUNTS_URL: ' ', SIGN_IN_ACCOUNTS_REALM: '' })).toEqual({
      on: false,
      missing: [],
    });
  });

  it('names every missing one when only one is given', () => {
    expect(accountSettings({ SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts' })).toEqual({
      on: false,
      missing: ['SIGN_IN_ACCOUNTS_URL', 'SIGN_IN_ACCOUNTS_CLIENT_SECRET', 'SIGN_IN_ACCOUNTS_REALM'],
    });
  });

  it('keeps the secret as typed and trims the rest', () => {
    const read = accountSettings({
      ...SET,
      SIGN_IN_ACCOUNTS_URL: ' http://keycloak:8080 ',
      SIGN_IN_ACCOUNTS_CLIENT_ID: ' lms-accounts ',
      SIGN_IN_ACCOUNTS_CLIENT_SECRET: ' spaced secret ',
    });

    expect(read).toMatchObject({
      settings: {
        baseUrl: 'http://keycloak:8080',
        clientId: 'lms-accounts',
        clientSecret: ' spaced secret ',
      },
    });
  });
});

describe('the base address', () => {
  it.each([
    ['http://keycloak:8080/', 'http://keycloak:8080'],
    ['https://id.example.org/auth/', 'https://id.example.org/auth'],
    ['https://id.example.org/auth', 'https://id.example.org/auth'],
  ])('reads %s as %s', (given, baseUrl) => {
    expect(accountSettings({ ...SET, SIGN_IN_ACCOUNTS_URL: given })).toMatchObject({
      settings: { baseUrl },
    });
  });

  it.each([
    'keycloak:8080',
    'ftp://id.example.org',
    'https://admin:word@id.example.org',
    'https://id.example.org/?realm=lms',
  ])('refuses %s, naming the setting and never the value', (given) => {
    const read = () => accountSettings({ ...SET, SIGN_IN_ACCOUNTS_URL: given });

    expect(read).toThrow(/SIGN_IN_ACCOUNTS_URL/);
    expect(read).not.toThrow(given);
  });
});

describe('the realm, when it is not set', () => {
  const rest = without('SIGN_IN_ACCOUNTS_REALM');
  const realmOf = (env: Record<string, string>) => {
    const read = accountSettings({ ...rest, ...env });
    return read.on ? read.settings.realm : read.missing;
  };

  it.each([
    [{ OIDC_ISSUER: 'https://id.example.org/realms/lms' }, 'lms'],
    [{ OIDC_ISSUER: 'https://id.example.org/auth/realms/north%20school/' }, 'north school'],
    [{ OIDC_JWKS_URL: 'http://keycloak:8080/realms/lms/protocol/openid-connect/certs' }, 'lms'],
    [{ OIDC_REALM: 'campus' }, 'campus'],
  ])('comes from the sign-in settings %o', (env, realm) => {
    expect(realmOf(env)).toBe(realm);
  });

  it('prefers the issuer, then the key address, then OIDC_REALM', () => {
    const keys = 'http://keycloak:8080/realms/keys/protocol/openid-connect/certs';

    expect(
      realmOf({
        OIDC_ISSUER: 'https://id.example.org/realms/issuer',
        OIDC_JWKS_URL: keys,
        OIDC_REALM: 'named',
      }),
    ).toBe('issuer');
    expect(realmOf({ OIDC_JWKS_URL: keys, OIDC_REALM: 'named' })).toBe('keys');
  });

  it('is overridden by its own setting', () => {
    const read = accountSettings({ ...SET, OIDC_ISSUER: 'https://id.example.org/realms/lms' });

    expect(read).toMatchObject({ settings: { realm: 'school' } });
  });

  it.each([
    [{}],
    [{ OIDC_ISSUER: 'https://sign-in.example.org/tenant-a' }],
    [{ OIDC_ISSUER: 'not an address' }],
  ])('is missing when the sign-in settings %o name none', (env) => {
    expect(realmOf(env)).toEqual(['SIGN_IN_ACCOUNTS_REALM']);
  });
});
