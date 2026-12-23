import { describe, expect, it, vi } from 'vitest';
import {
  discoverIssuer,
  issuerSetting,
  webUrlSetting,
  extraSchemas,
  isRealInstall,
  oidcDiscoveryUrl,
  s3Endpoint,
} from '../config.js';

describe('isRealInstall', () => {
  it.each([
    [undefined, true],
    ['production', true],
    ['staging', true],
    ['development', false],
    ['test', false],
  ])('with NODE_ENV %s is %s', (NODE_ENV, real) => {
    expect(isRealInstall({ NODE_ENV })).toBe(real);
  });
});

describe('s3Endpoint', () => {
  it('uses S3_ENDPOINT when it is set', () => {
    expect(s3Endpoint({ S3_ENDPOINT: 'http://storage:8333', S3_HOST: 'x' })).toBe(
      'http://storage:8333',
    );
  });
  it('builds the URL from S3_HOST and S3_PORT, as platforms hand out bare hostnames', () => {
    expect(s3Endpoint({ S3_HOST: 'files-abc', S3_PORT: '9000' })).toBe('http://files-abc:9000');
  });
  it('defaults the port to 8333', () => {
    expect(s3Endpoint({ S3_HOST: 'files-abc' })).toBe('http://files-abc:8333');
  });
  it('is undefined when nothing is set', () => {
    expect(s3Endpoint({})).toBeUndefined();
  });
});

const privateKeys = {
  OIDC_JWKS_URL: 'http://auth-xyz:8080/realms/lms/protocol/openid-connect/certs',
};

describe('oidcDiscoveryUrl', () => {
  it('uses OIDC_ISSUER when it is set', () => {
    expect(oidcDiscoveryUrl({ OIDC_ISSUER: 'https://id.example.com/realms/lms/' })).toBe(
      'https://id.example.com/realms/lms/.well-known/openid-configuration',
    );
  });
  it('keeps the private key origin, path prefix and realm even if a different host is supplied', () => {
    expect(
      oidcDiscoveryUrl({
        KEYCLOAK_HOST: 'unrelated.example.test',
        OIDC_JWKS_URL:
          'https://auth.railway.internal:8443/prefix/realms/training/protocol/openid-connect/certs/',
      }),
    ).toBe(
      'https://auth.railway.internal:8443/prefix/realms/training/.well-known/openid-configuration',
    );
  });
  it('uses OIDC_REALM on the private origin for a custom key path', () => {
    expect(
      oidcDiscoveryUrl({ OIDC_JWKS_URL: 'http://auth-xyz:8080/certs', OIDC_REALM: 'training' }),
    ).toBe('http://auth-xyz:8080/realms/training/.well-known/openid-configuration');
  });
  it('treats a certs path outside a Keycloak realm as a custom key path', () => {
    expect(
      oidcDiscoveryUrl({ OIDC_JWKS_URL: 'http://auth/other/protocol/openid-connect/certs' }),
    ).toBe('http://auth/realms/lms/.well-known/openid-configuration');
  });
  it.each([
    'localhost',
    '10.2.3.4',
    '172.16.0.1',
    '192.168.0.1',
    '[::1]',
    '[fd00::2]',
    'auth.lms.svc.cluster.local',
  ])('allows private keys at %s', (host) => {
    expect(oidcDiscoveryUrl({ OIDC_JWKS_URL: `http://${host}:8080/certs` })).toBe(
      `http://${host}:8080/realms/lms/.well-known/openid-configuration`,
    );
  });
  it('is undefined when nothing is set', () => {
    expect(oidcDiscoveryUrl({})).toBeUndefined();
  });
});

describe('issuerSetting', () => {
  const KEYCLOAK_PUBLIC_URL = 'https://auth-x.onrender.com';

  it('adds the realm to the address of our own Keycloak', () => {
    const issuer = `${KEYCLOAK_PUBLIC_URL}/realms/lms`;
    expect(issuerSetting({ KEYCLOAK_PUBLIC_URL })).toBe(issuer);
    expect(issuerSetting({ KEYCLOAK_PUBLIC_URL: ` ${KEYCLOAK_PUBLIC_URL}/ ` })).toBe(issuer);
    expect(issuerSetting({ KEYCLOAK_PUBLIC_URL, OIDC_REALM: 'our school' })).toBe(
      `${KEYCLOAK_PUBLIC_URL}/realms/our%20school`,
    );
  });
  it('lets OIDC_ISSUER win, and leaves discovery on when neither is set', () => {
    const OIDC_ISSUER = 'https://id.example.org/realms/lms';
    expect(issuerSetting({ KEYCLOAK_PUBLIC_URL, OIDC_ISSUER })).toBe(OIDC_ISSUER);
    expect(issuerSetting({ KEYCLOAK_PUBLIC_URL: ' ', OIDC_ISSUER: '' })).toBeUndefined();
  });
});

describe('webUrlSetting', () => {
  const LMS_WEB_DEFAULT_URL = 'https://web-x.onrender.com';

  it('takes the address of the platform until an operator sets their own', () => {
    const LMS_WEB_URL = 'https://learn.example.org';
    expect(webUrlSetting({ LMS_WEB_DEFAULT_URL })).toBe(LMS_WEB_DEFAULT_URL);
    expect(webUrlSetting({ LMS_WEB_DEFAULT_URL, LMS_WEB_URL: '' })).toBe(LMS_WEB_DEFAULT_URL);
    expect(webUrlSetting({ LMS_WEB_DEFAULT_URL, LMS_WEB_URL })).toBe(LMS_WEB_URL);
    expect(webUrlSetting({})).toBeUndefined();
  });
});

describe('discoverIssuer', () => {
  const answer = (status: number, body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  it('returns OIDC_ISSUER without a request', async () => {
    const issuer = await discoverIssuer(
      { OIDC_ISSUER: 'https://id.example.com/realms/lms' },
      () => {
        throw new Error('no request expected');
      },
    );
    expect(issuer).toBe('https://id.example.com/realms/lms');
  });
  it.each([
    undefined,
    '',
    'https://id.example.test/certs',
    'http://172.32.0.1/certs',
    'http://[2001:db8::1]/certs',
  ])('does not fetch with a host alone or a public key URL (%s)', async (keys) => {
    const fetchFn = vi.fn<typeof fetch>();
    expect(
      await discoverIssuer({ KEYCLOAK_HOST: 'auth', OIDC_JWKS_URL: keys }, fetchFn),
    ).toBeUndefined();
    expect(fetchFn).not.toHaveBeenCalled();
  });
  it.each([
    '',
    'not a URL',
    'https:invalid',
    'https:/invalid',
    'https://id.example.test\\bad',
    'file:///invalid',
    'https://user@auth/realms/lms',
    'https://auth/?token=value',
    'https://auth/#fragment',
  ])('rejects an unusable issuer %s', async (issuer) => {
    await expect(discoverIssuer(privateKeys, answer(200, { issuer }))).rejects.toThrow(
      /discovered issuer/i,
    );
  });
  it.each(['id.example.test', 'auth', '10.0.0.1', '127.example.test', '[fd00::1]'])(
    'requires HTTPS for a discovered issuer on %s',
    async (host) => {
      const issuer = `http://${host}/realms/lms`;
      await expect(discoverIssuer(privateKeys, answer(200, { issuer }))).rejects.toThrow(/https/i);
    },
  );
  it.each(['localhost', '127.0.0.1', '127.0.0.2', '[::1]'])(
    'allows HTTP on loopback at %s',
    async (host) => {
      const issuer = `http://${host}:8080/realms/lms`;
      await expect(discoverIssuer(privateKeys, answer(200, { issuer }))).resolves.toBe(issuer);
    },
  );
  it.each([
    [privateKeys, '/realms/other'],
    [privateKeys, '/realms/lms/'],
    [privateKeys, '/other/realms/lms'],
    [privateKeys, '/other/../realms/lms'],
    [privateKeys, '/realms/other/%2e%2e/lms'],
    [
      { OIDC_JWKS_URL: 'http://auth/prefix/realms/training/protocol/openid-connect/certs' },
      '/realms/training',
    ],
    [{ OIDC_JWKS_URL: 'http://auth/certs', OIDC_REALM: 'training' }, '/realms/lms'],
    [{ OIDC_JWKS_URL: 'http://auth/certs' }, '/realms/training'],
    [{ OIDC_JWKS_URL: 'http://auth/other/protocol/openid-connect/certs' }, '/other'],
  ] as const)(
    'rejects a discovered issuer outside the configured realm for %j at %s',
    async (env, path) => {
      const issuer = `https://id.example.test${path}`;
      await expect(discoverIssuer(env, answer(200, { issuer }))).rejects.toThrow(/realm/i);
    },
  );
  it.each([
    [
      { OIDC_JWKS_URL: 'http://auth/prefix/realms/training/protocol/openid-connect/certs/' },
      '/prefix/realms/training',
    ],
    [
      { OIDC_JWKS_URL: 'http://auth/certs', OIDC_REALM: 'staff training' },
      '/realms/staff%20training',
    ],
    [{ OIDC_JWKS_URL: 'http://auth/certs' }, '/realms/lms'],
  ] as const)('accepts the configured realm for %j at %s', async (env, path) => {
    const issuer = `https://id.example.test${path}`;
    await expect(discoverIssuer(env, answer(200, { issuer }))).resolves.toBe(issuer);
  });
  it('reads the public issuer from the private discovery address', async () => {
    const issuer = await discoverIssuer(
      privateKeys,
      answer(200, { issuer: 'https://auth-xyz.onrender.com/realms/lms' }),
    );
    expect(issuer).toBe('https://auth-xyz.onrender.com/realms/lms');
  });
  it('fails when the realm is missing', async () => {
    await expect(discoverIssuer(privateKeys, answer(404, {}))).rejects.toThrow('404');
  });
  it('fails when the document has no issuer', async () => {
    await expect(discoverIssuer(privateKeys, answer(200, {}))).rejects.toThrow('no issuer');
  });
});

describe('extraSchemas', () => {
  it('splits and trims the list', () => {
    expect(extraSchemas({ DB_EXTRA_SCHEMAS: 'keycloak, audit' })).toEqual(['keycloak', 'audit']);
  });
  it('is empty when unset', () => {
    expect(extraSchemas({})).toEqual([]);
  });
  it('refuses names that are not plain identifiers', () => {
    expect(() => extraSchemas({ DB_EXTRA_SCHEMAS: 'x; drop table y' })).toThrow('invalid');
  });
});
