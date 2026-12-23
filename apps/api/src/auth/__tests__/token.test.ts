import { PEOPLE_LIMITS } from '@open-lms/contracts';
import { base64url, SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { ApiError } from '../../errors.js';
import { createTokenVerifier, lazyVerifier, type VerifyToken } from '../token.js';

async function codeOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
    return 'accepted';
  } catch (err) {
    return err instanceof ApiError ? err.code : `not an ApiError: ${String(err)}`;
  }
}

describe('with the sign-in server answering', () => {
  let idp: FakeIdentityProvider;
  let verify: VerifyToken;

  beforeAll(async () => {
    idp = await startIdentityProvider();
    verify = createTokenVerifier({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE });
  });

  afterAll(async () => {
    await idp.close();
  });

  it('reads who the token is for', async () => {
    expect(await verify(await idp.token())).toEqual({
      subject: 'subject-1',
      email: 'ada@example.test',
      emailVerified: true,
      otpVerified: false,
    });
  });

  it.each([
    { amr: ['otp'], expected: true },
    { amr: ['pwd', 'otp'], expected: true },
    { amr: ['pwd'], expected: false },
    { amr: 'otp', expected: false },
    { amr: ['not-otp'], expected: false },
  ])('reads OTP evidence from amr=$amr', async ({ amr, expected }) => {
    const claims = await verify(await idp.token({ amr, acr: '1' }));
    expect(claims.otpVerified).toBe(expected);
  });

  it.each([
    { saml_idp: 'work-sso', expected: true },
    { saml_idp: '', expected: undefined },
    { saml_idp: ['work-sso'], expected: undefined },
    { saml_idp: undefined, expected: undefined },
  ])('reads a sign-in through a school from saml_idp=$saml_idp', async ({ saml_idp, expected }) => {
    expect((await verify(await idp.token({ saml_idp }))).throughSchool).toBe(expected);
  });

  it.each([
    ['is false', { email_verified: false }],
    ['is missing', { email_verified: undefined }],
    ['is the text "true"', { email_verified: 'true' }],
  ])('does not call the email verified when the claim %s', async (_case, claims) => {
    expect((await verify(await idp.token(claims))).emailVerified).toBe(false);
  });

  it('reads exact group paths once and ignores names that cannot match a full path', async () => {
    const groups = [
      '/Staff/Editors',
      '/Staff/Editors',
      'Editors',
      '/Bad\0Name',
      '/A\u200bB',
      '/A\u202eB',
      '/Other',
    ];
    expect((await verify(await idp.token({ groups }))).groups).toEqual([
      '/Staff/Editors',
      '/Other',
    ]);
  });

  it.each([
    ['a string', '/Editors'],
    ['an object', { name: '/Editors' }],
    ['a mixed array', ['/Editors', 7]],
  ])('ignores the entire groups claim when it is %s', async (_label, groups) => {
    expect((await verify(await idp.token({ groups }))).groups).toBeUndefined();
  });

  it('reads the name without the spaces around it', async () => {
    expect((await verify(await idp.token({ name: '  Ada Example ' }))).name).toBe('Ada Example');
  });

  it.each([
    ['is missing', undefined],
    ['is blank', '  '],
    ['is not text', 7],
    ['is longer than a name can be', 'a'.repeat(PEOPLE_LIMITS.displayName + 1)],
    ['has a line break', 'Ada\nExample'],
  ])('carries no name when the claim %s', async (_case, name) => {
    expect((await verify(await idp.token({ name }))).name).toBeUndefined();
  });

  it('carries no email when the token has none', async () => {
    const claims = await verify(await idp.token({ email: undefined }));
    expect(claims).toEqual({
      subject: 'subject-1',
      email: undefined,
      emailVerified: true,
      otpVerified: false,
    });
  });

  it.each([
    ['one of several audiences', { aud: ['account', AUDIENCE] }],
    ['the client the token was issued to', { aud: 'account', azp: AUDIENCE }],
  ])('accepts a token whose audience is %s', async (_case, claims) => {
    expect(await codeOf(verify(await idp.token(claims)))).toBe('accepted');
  });

  it('accepts a token with no audience when it was issued to our client', async () => {
    const claims = { aud: undefined, azp: AUDIENCE };
    expect(await codeOf(verify(await idp.token(claims)))).toBe('accepted');
  });

  it.each(['at+jwt', 'application/at+jwt', 'AT+JWT'])(
    'accepts a token marked as an access token in its header (%s)',
    async (headerType) => {
      const token = await idp.token({ typ: undefined }, { headerType });
      expect(await codeOf(verify(token))).toBe('accepted');
    },
  );

  it('refuses a token that nothing marks as an access token', async () => {
    expect(await codeOf(verify(await idp.token({ typ: undefined })))).toBe('unauthenticated');
    const plain = await idp.token({ typ: undefined }, { headerType: 'JWT' });
    expect(await codeOf(verify(plain))).toBe('unauthenticated');
  });

  it.each([
    ['from another issuer', { iss: 'https://elsewhere.example.test' }],
    ['for another audience', { aud: 'another-app', azp: 'another-app' }],
    ['with no audience at all', { aud: undefined }],
    ['that is an ID token', { typ: 'ID' }],
    ['that is a refresh token', { typ: 'Refresh' }],
    ['with no subject', { sub: undefined }],
    ['with an empty subject', { sub: '' }],
    ['whose subject is not text', { sub: 123 as unknown as string }],
    ['that is not valid yet', { nbf: Math.floor(Date.now() / 1000) + 3600 }],
  ])('refuses a token %s', async (_case, claims) => {
    expect(await codeOf(verify(await idp.token(claims)))).toBe('unauthenticated');
  });

  it('refuses an expired token', async () => {
    expect(await codeOf(verify(await idp.token({}, { expiresIn: '-1m' })))).toBe('unauthenticated');
  });

  it('refuses a token that never expires', async () => {
    expect(await codeOf(verify(await idp.token({}, { expiresIn: null })))).toBe('unauthenticated');
  });

  it('refuses a token signed with a key that is not ours', async () => {
    expect(await codeOf(verify(await idp.token({}, { key: idp.otherKey })))).toBe(
      'unauthenticated',
    );
  });

  it('refuses a token naming a key we do not have', async () => {
    expect(await codeOf(verify(await idp.token({}, { kid: 'key-2' })))).toBe('unauthenticated');
  });

  it('refuses a token signed with our public key as a shared secret', async () => {
    const secret = new TextEncoder().encode(JSON.stringify(idp.publicJwk));
    const forged = await new SignJWT({
      iss: ISSUER,
      aud: AUDIENCE,
      sub: 'subject-1',
      typ: 'Bearer',
    })
      .setProtectedHeader({ alg: 'HS256', kid: 'key-1' })
      .setExpirationTime('5m')
      .sign(secret);
    expect(await codeOf(verify(forged))).toBe('unauthenticated');
  });

  it('refuses an unsigned token', async () => {
    const part = (value: object) => base64url.encode(JSON.stringify(value));
    const exp = Math.floor(Date.now() / 1000) + 300;
    const unsigned = `${part({ alg: 'none' })}.${part({ iss: ISSUER, aud: AUDIENCE, sub: 's', typ: 'Bearer', exp })}.`;
    expect(await codeOf(verify(unsigned))).toBe('unauthenticated');
  });

  it.each(['', 'not-a-token', 'a.b.c'])('refuses the text %j', async (text) => {
    expect(await codeOf(verify(text))).toBe('unauthenticated');
  });

  it('tells the caller the same thing whatever was wrong', async () => {
    const messages = await Promise.all(
      [idp.token({ iss: 'x' }), idp.token({}, { expiresIn: '-1m' }), Promise.resolve('junk')].map(
        async (token) => verify(await token).catch((err: Error) => err.message),
      ),
    );
    expect(new Set(messages).size).toBe(1);
  });
});

describe('the signing keys', () => {
  it('are not fetched until the first token arrives, then kept', async () => {
    const idp = await startIdentityProvider();
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });
    expect(idp.keyFetches()).toBe(0);

    await verify(await idp.token());
    await verify(await idp.token());

    expect(idp.keyFetches()).toBe(1);
    await idp.close();
  });
});

describe('when the sign-in server cannot be reached', () => {
  it('says sign-in is unavailable, not that the token is bad', async () => {
    const idp = await startIdentityProvider();
    const token = await idp.token();
    await idp.close();
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });

    expect(await codeOf(verify(token))).toBe('auth_unavailable');
  });

  it('says the same when the key address answers with an error, and recovers', async () => {
    const idp = await startIdentityProvider();
    const verify = createTokenVerifier(
      { issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE },
      { cooldownMs: 0, retryAfterMs: 0 },
    );
    idp.failWith(500);
    expect(await codeOf(verify(await idp.token()))).toBe('auth_unavailable');

    idp.failWith(200);
    expect(await codeOf(verify(await idp.token()))).toBe('accepted');
    await idp.close();
  });
});

describe('while the sign-in server is down', () => {
  it('answers at once without asking it again, then tries again after the wait', async () => {
    const idp = await startIdentityProvider();
    const verify = createTokenVerifier(
      { issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE },
      { retryAfterMs: 150 },
    );
    const token = await idp.token();
    idp.failWith(500);

    expect(await codeOf(verify(token))).toBe('auth_unavailable');
    expect(await codeOf(verify(token))).toBe('auth_unavailable');
    expect(idp.keyFetches()).toBe(1);

    idp.failWith(200);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await codeOf(verify(token))).toBe('accepted');
    await idp.close();
  });

  it('does not stop checking because of a bad token', async () => {
    const idp = await startIdentityProvider();
    const verify = createTokenVerifier({
      issuer: ISSUER,
      jwksUrl: idp.jwksUrl,
      audience: AUDIENCE,
    });

    expect(await codeOf(verify(await idp.token({}, { key: idp.otherKey })))).toBe(
      'unauthenticated',
    );
    expect(await codeOf(verify(await idp.token()))).toBe('accepted');
    await idp.close();
  });
});

describe('lazyVerifier', () => {
  it('loads the settings on the first token and reuses them', async () => {
    const idp = await startIdentityProvider();
    let loads = 0;
    const verify = lazyVerifier(() => {
      loads += 1;
      return Promise.resolve({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE });
    });
    expect(loads).toBe(0);

    await verify(await idp.token());
    await verify(await idp.token());

    expect(loads).toBe(1);
    await idp.close();
  });

  it('says sign-in is unavailable while the settings cannot be loaded, then recovers', async () => {
    const idp = await startIdentityProvider();
    let ready = false;
    const verify = lazyVerifier(
      () =>
        ready
          ? Promise.resolve({ issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE })
          : Promise.reject(new Error('discovery returned 503')),
      0,
    );
    expect(await codeOf(verify(await idp.token()))).toBe('auth_unavailable');

    ready = true;
    expect(await codeOf(verify(await idp.token()))).toBe('accepted');
    await idp.close();
  });

  it('does not load again straight after a failure, and keeps the reason', async () => {
    let loads = 0;
    const verify = lazyVerifier(() => {
      loads += 1;
      return Promise.reject(new Error('discovery returned 503'));
    });

    const first = await verify('a').catch((err: Error) => err);
    const second = await verify('b').catch((err: Error) => err);

    expect(loads).toBe(1);
    expect([first, second].map((err) => (err as ApiError).code)).toEqual([
      'auth_unavailable',
      'auth_unavailable',
    ]);
    expect((second as ApiError).cause).toEqual(new Error('discovery returned 503'));
  });

  it('loads once when several first tokens arrive while it is still loading', async () => {
    const idp = await startIdentityProvider();
    const tokens = [await idp.token(), await idp.token()];
    let loads = 0;
    let finish: () => void = () => undefined;
    const settings = { issuer: ISSUER, jwksUrl: idp.jwksUrl, audience: AUDIENCE };
    const verify = lazyVerifier(() => {
      loads += 1;
      return new Promise((resolve) => {
        finish = () => resolve(settings);
      });
    });

    const both = Promise.all(tokens.map((token) => verify(token)));
    await new Promise((resolve) => setTimeout(resolve, 0));
    finish();

    expect((await both).map((claims) => claims.subject)).toHaveLength(2);
    expect(loads).toBe(1);
    await idp.close();
  });
});
