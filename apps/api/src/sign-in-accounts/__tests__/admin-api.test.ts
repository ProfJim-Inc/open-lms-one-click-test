import { describe, expect, it } from 'vitest';
import { adminCalls } from '../admin-api.js';
import { AccountsFault } from '../fault.js';
import { tokenSource } from '../token.js';
import { ADMIN, fakeHttp, faultOf, ok, SETTINGS, tokenAnswer, TOKEN_URL } from './fake-http.js';

const calls = (fake: ReturnType<typeof fakeHttp>) =>
  adminCalls(SETTINGS, fake.http, tokenSource(SETTINGS, fake.http));
const urls = (fake: ReturnType<typeof fakeHttp>) => fake.asked.map((request) => request.url);

describe('adminCalls', () => {
  it('asks the realm’s admin address with the token', async () => {
    const fake = fakeHttp(tokenAnswer('token-1'), ok([{ id: 'u1' }]));

    const answer = await calls(fake)({ method: 'GET', path: '/users?max=2' });

    expect(answer).toEqual({ status: 200, body: [{ id: 'u1' }] });
    expect(fake.asked[1]).toEqual({
      method: 'GET',
      url: `${ADMIN}/users?max=2`,
      headers: { authorization: 'Bearer token-1', accept: 'application/json' },
    });
  });

  it('sends a body as JSON', async () => {
    const fake = fakeHttp(tokenAnswer('token-1'), ok(undefined, 201));

    await calls(fake)({ method: 'POST', path: '/users', body: { username: 'a' } });

    expect(fake.asked[1]).toEqual({
      method: 'POST',
      url: `${ADMIN}/users`,
      headers: {
        authorization: 'Bearer token-1',
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: '{"username":"a"}',
    });
  });

  it('encodes the realm in the address', async () => {
    const fake = fakeHttp(tokenAnswer(), ok([]));
    const settings = { ...SETTINGS, realm: 'north school' };

    await adminCalls(
      settings,
      fake.http,
      tokenSource(settings, fake.http),
    )({
      method: 'GET',
      path: '/users',
    });

    expect(fake.asked[1].url).toBe('http://keycloak:8080/admin/realms/north%20school/users');
  });

  it('uses one token for the calls that follow', async () => {
    const fake = fakeHttp(tokenAnswer(), ok([]), ok([]));
    const call = calls(fake);

    await call({ method: 'GET', path: '/users' });
    await call({ method: 'GET', path: '/users' });

    expect(urls(fake)).toEqual([TOKEN_URL, `${ADMIN}/users`, `${ADMIN}/users`]);
  });

  it('signs in again, once, when the server no longer takes the token', async () => {
    const fake = fakeHttp(tokenAnswer('old'), ok(undefined, 401), tokenAnswer('new'), ok([]));

    const answer = await calls(fake)({ method: 'GET', path: '/users' });

    expect(answer.status).toBe(200);
    expect(urls(fake)).toEqual([TOKEN_URL, `${ADMIN}/users`, TOKEN_URL, `${ADMIN}/users`]);
    expect(fake.asked[3].headers?.authorization).toBe('Bearer new');
  });

  it('answers the second 401 as it is, and signs in no third time', async () => {
    const fake = fakeHttp(
      tokenAnswer('old'),
      ok(undefined, 401),
      tokenAnswer('new'),
      ok(undefined, 401),
    );

    const answer = await calls(fake)({ method: 'GET', path: '/users' });

    expect(answer.status).toBe(401);
    expect(fake.asked).toHaveLength(4);
  });

  it('keeps the new token for the next call', async () => {
    const fake = fakeHttp(tokenAnswer('old'), ok(undefined, 401), tokenAnswer('new'), ok([]));
    const call = calls(fake);
    await call({ method: 'GET', path: '/users' });
    fake.next(ok([]));

    await call({ method: 'GET', path: '/users' });

    expect(fake.asked).toHaveLength(5);
    expect(fake.asked[4].headers?.authorization).toBe('Bearer new');
  });

  it.each([403, 404, 409, 500])('answers %i as it is, without signing in again', async (status) => {
    const fake = fakeHttp(tokenAnswer(), ok(undefined, status));

    expect((await calls(fake)({ method: 'GET', path: '/users' })).status).toBe(status);
    expect(fake.asked).toHaveLength(2);
  });

  it('passes on a fault of the request, and one of the sign-in', async () => {
    const down = fakeHttp(tokenAnswer(), new AccountsFault('timeout'));
    const refused = fakeHttp(ok(undefined, 401));

    expect((await faultOf(calls(down)({ method: 'GET', path: '/users' }))).reason).toBe('timeout');
    expect(await faultOf(calls(refused)({ method: 'GET', path: '/users' }))).toMatchObject({
      reason: 'status',
      step: 'token',
      status: 401,
    });
  });
});
