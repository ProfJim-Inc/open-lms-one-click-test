import { describe, expect, it } from 'vitest';
import { AccountsFault } from '../fault.js';
import { tokenSource } from '../token.js';
import { fakeHttp, faultOf, ok, SETTINGS, tokenAnswer, TOKEN_URL } from './fake-http.js';

const clock = (start = 1_000_000) => {
  const at = { now: start };
  return { now: () => at.now, pass: (seconds: number) => void (at.now += seconds * 1000) };
};

describe('tokenSource', () => {
  it('asks as the service client, with the secret in the body and never in the address', async () => {
    const fake = fakeHttp(tokenAnswer());

    expect(await tokenSource(SETTINGS, fake.http).get()).toBe('token-1');

    expect(fake.asked).toEqual([
      {
        method: 'POST',
        url: TOKEN_URL,
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=client_credentials&client_id=lms-accounts&client_secret=a-very-secret-value',
      },
    ]);
  });

  it('encodes a realm, a client and a secret that hold more than letters', async () => {
    const fake = fakeHttp(tokenAnswer());
    const odd = { ...SETTINGS, realm: 'north school', clientId: 'a&b', clientSecret: 'p=1&q 2' };

    await tokenSource(odd, fake.http).get();

    expect(fake.asked[0].url).toBe(
      'http://keycloak:8080/realms/north%20school/protocol/openid-connect/token',
    );
    expect(fake.asked[0].body).toBe(
      'grant_type=client_credentials&client_id=a%26b&client_secret=p%3D1%26q+2',
    );
  });

  it('uses one token again until shortly before it runs out', async () => {
    const fake = fakeHttp(tokenAnswer('token-1', 300));
    const time = clock();
    const tokens = tokenSource(SETTINGS, fake.http, time.now);

    await tokens.get();
    time.pass(269);

    expect(await tokens.get()).toBe('token-1');
    expect(fake.asked).toHaveLength(1);
  });

  it('asks for a new one thirty seconds before the old one runs out', async () => {
    const fake = fakeHttp(tokenAnswer('token-1', 300), tokenAnswer('token-2', 300));
    const time = clock();
    const tokens = tokenSource(SETTINGS, fake.http, time.now);

    await tokens.get();
    time.pass(270);

    expect(await tokens.get()).toBe('token-2');
    expect(fake.asked).toHaveLength(2);
  });

  it('asks once for callers that come at the same moment', async () => {
    const fake = fakeHttp(tokenAnswer());
    const tokens = tokenSource(SETTINGS, fake.http);

    const got = await Promise.all([tokens.get(), tokens.get(), tokens.get()]);

    expect(got).toEqual(['token-1', 'token-1', 'token-1']);
    expect(fake.asked).toHaveLength(1);
  });

  it('asks again after it was told to forget the token', async () => {
    const fake = fakeHttp(tokenAnswer('token-1'), tokenAnswer('token-2'));
    const tokens = tokenSource(SETTINGS, fake.http);

    await tokens.get();
    tokens.forget();

    expect(await tokens.get()).toBe('token-2');
  });

  it.each([
    ['says nothing of how long it lasts', ok({ access_token: 'token-1' })],
    ['lasts no time', tokenAnswer('token-1', 0)],
    ['gives a time that is not a number', tokenAnswer('token-1', 'soon')],
  ])('does not keep a token that %s', async (_what, first) => {
    const fake = fakeHttp(first, tokenAnswer('token-2'));
    const tokens = tokenSource(SETTINGS, fake.http);

    expect(await tokens.get()).toBe('token-1');
    expect(await tokens.get()).toBe('token-2');
  });

  it.each([401, 403, 500, 503])('is a fault when the server answers %i', async (status) => {
    const fake = fakeHttp(ok({ error: 'unauthorized_client' }, status));

    const fault = await faultOf(tokenSource(SETTINGS, fake.http).get());

    expect(fault).toMatchObject({ reason: 'status', step: 'token', status });
    expect(fault.message).toBe(`the sign-in server answered ${status} to token`);
  });

  it.each([
    ['nothing', undefined],
    ['a list', []],
    ['no token', { expires_in: 300 }],
    ['an empty token', { access_token: '', expires_in: 300 }],
    ['a token that is not text', { access_token: 7, expires_in: 300 }],
  ])('is a fault when the answer holds %s', async (_what, body) => {
    const fault = await faultOf(tokenSource(SETTINGS, fakeHttp(ok(body)).http).get());

    expect(fault).toMatchObject({ reason: 'unreadable', step: 'token' });
  });

  it('keeps no failure: the next caller asks again', async () => {
    const fake = fakeHttp(new AccountsFault('timeout'), tokenAnswer('token-2'));
    const tokens = tokenSource(SETTINGS, fake.http);

    expect((await faultOf(tokens.get())).reason).toBe('timeout');
    expect(await tokens.get()).toBe('token-2');
  });
});
