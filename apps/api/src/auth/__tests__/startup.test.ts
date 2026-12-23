import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AUDIENCE,
  ISSUER,
  startIdentityProvider,
  type FakeIdentityProvider,
} from '../../__tests__/identity-provider.js';
import { PERSON } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { type LogEntry } from '../../http/request-context.js';
import { startSignIn } from '../authenticate.js';

let idp: FakeIdentityProvider;
let keys: string;

beforeAll(async () => {
  idp = await startIdentityProvider();
  keys = `${idp.jwksUrl.origin}/realms/lms/protocol/openid-connect/certs`;
});
afterAll(async () => {
  await idp.close();
});
afterEach(() => {
  vi.useRealTimers();
});

function start(env: Record<string, string | undefined>, fetchFn: typeof fetch) {
  const logs: LogEntry[] = [];
  const authenticate = startSignIn(
    env,
    () => Promise.resolve(PERSON),
    (line) => logs.push(line),
    fetchFn,
  );
  const app = createApp({ authenticate });
  const me = (token: string) => request(app).get('/me').set('authorization', `Bearer ${token}`);
  return { app, logs, me };
}

describe('sign-in at startup', () => {
  it('uses the configured issuer even with private keys, without learning another issuer', async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const issuer = 'https://explicit.example.test/realms/lms';
    const { me, logs } = start(
      { OIDC_ISSUER: issuer, OIDC_AUDIENCE: AUDIENCE, OIDC_JWKS_URL: keys },
      fetchFn,
    );
    await me(await idp.token({ iss: issuer })).expect(200);
    await me(await idp.token()).expect(401);
    await me(await idp.token({ iss: issuer, aud: 'other' })).expect(401);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(logs).toContainEqual(expect.objectContaining({ level: 'info', issuer }));
  });

  it.each([
    { KEYCLOAK_HOST: 'auth', OIDC_AUDIENCE: AUDIENCE },
    { OIDC_JWKS_URL: '', OIDC_AUDIENCE: AUDIENCE },
    { OIDC_JWKS_URL: 'https://keys.example.test/certs', OIDC_AUDIENCE: AUDIENCE },
    { OIDC_JWKS_URL: 'http://auth:8080/certs' },
    { OIDC_ISSUER: ISSUER, OIDC_JWKS_URL: 'http://auth:8080/certs', OIDC_AUDIENCE: ' ' },
    { OIDC_ISSUER: 'invalid', OIDC_JWKS_URL: 'http://auth:8080/certs', OIDC_AUDIENCE: AUDIENCE },
  ])('keeps sign-in unavailable without valid settings %j', async (env) => {
    const fetchFn = vi.fn<typeof fetch>();
    const { app, me, logs } = start(env, fetchFn);
    await me(await idp.token()).expect(503);
    await request(app).get('/me').expect(503);
    await request(app).get('/health').expect(200);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(logs).toContainEqual(
      expect.objectContaining({ level: 'error', msg: expect.stringMatching(/OIDC_/) }),
    );
  });

  it('retries before the first token, then pins the issuer, audience and private keys', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new Error('not ready'))
      .mockResolvedValueOnce(Response.json({ issuer: 'https:/invalid' }))
      .mockResolvedValueOnce(
        Response.json({ issuer: ISSUER, jwks_uri: 'https://unused.example.test/keys' }),
      );
    const env = { OIDC_ISSUER: '', OIDC_JWKS_URL: keys, OIDC_AUDIENCE: AUDIENCE };
    const { me, logs } = start(env, fetchFn);
    // A retry must use the same startup configuration, even if the caller changes it.
    env.OIDC_ISSUER = 'https://later.example.test';
    env.OIDC_AUDIENCE = 'other';
    expect(fetchFn).toHaveBeenCalledWith(
      `${idp.jwksUrl.origin}/realms/lms/.well-known/openid-configuration`,
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) }),
    );
    await me(await idp.token()).expect(503);
    await vi.advanceTimersByTimeAsync(6999);
    expect(fetchFn).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(logs).toContainEqual(expect.objectContaining({ level: 'info', issuer: ISSUER }));
    vi.useRealTimers();
    await me(await idp.token()).expect(200);
    await me(await idp.token({ aud: 'other' })).expect(401);
    await me(await idp.token({ iss: 'https://other.example.test' })).expect(401);
    await me(await idp.token()).expect(200);
    expect(fetchFn).toHaveBeenCalledTimes(4);
  });

  it('warns on every failure without logging credentials, fetch errors or response content', async () => {
    vi.useFakeTimers();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new Error('fetch failed: https://user:secret@auth/'))
      .mockRejectedValueOnce(new DOMException('secret timeout', 'TimeoutError'))
      .mockResolvedValueOnce(new Response('secret body'))
      .mockResolvedValueOnce(Response.json({ issuer: 'https://secret@auth/realms/lms' }))
      .mockResolvedValueOnce(Response.json({ issuer: 'http://secret.example.test/realms/lms' }))
      .mockResolvedValueOnce(Response.json({ issuer: 'https://auth/realms/secret' }))
      .mockResolvedValueOnce(Response.json({ issuer: ISSUER }));
    const { logs } = start({ OIDC_JWKS_URL: keys, OIDC_AUDIENCE: AUDIENCE }, fetchFn);
    await vi.advanceTimersByTimeAsync(91_000);
    expect(logs.map(({ level, reason }) => [level, reason])).toEqual([
      ['warn', expect.stringMatching(/503/)],
      ['warn', expect.stringMatching(/request|fetch/i)],
      ['warn', expect.stringMatching(/timed out|timeout/i)],
      ['warn', expect.stringMatching(/json/i)],
      ['warn', expect.stringMatching(/discovered issuer.*username or password/i)],
      ['warn', expect.stringMatching(/https/i)],
      ['warn', expect.stringMatching(/realm/i)],
      ['info', undefined],
    ]);
    expect(JSON.stringify(logs)).not.toMatch(/secret|OIDC_ISSUER/);
  });

  it('continues at the backoff cap beyond 25 failures, then pins the issuer without a restart', async () => {
    vi.useFakeTimers();
    const times: number[] = [];
    let ready = false;
    const fetchFn = vi.fn<typeof fetch>(async () => {
      times.push(Date.now());
      return Response.json({ issuer: ready ? ISSUER : 'https://secret@invalid.example.test' });
    });
    const { logs, me } = start({ OIDC_JWKS_URL: keys, OIDC_AUDIENCE: AUDIENCE }, fetchFn);
    await vi.advanceTimersByTimeAsync(31_000 + 20 * 30_000);
    expect(times.slice(1, 8).map((time, i) => time - times[i])).toEqual([
      1000, 2000, 4000, 8000, 16000, 30000, 30000,
    ]);
    expect(times).toHaveLength(26);
    expect(logs.filter(({ level }) => level === 'warn')).toHaveLength(26);
    expect(JSON.stringify(logs)).not.toContain('secret');
    await me(await idp.token()).expect(503);
    ready = true;
    await vi.advanceTimersByTimeAsync(29_999);
    await me(await idp.token()).expect(503);
    expect(times).toHaveLength(26);
    await vi.advanceTimersByTimeAsync(1);
    expect(logs).toContainEqual(expect.objectContaining({ level: 'info', issuer: ISSUER }));
    ready = false;
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    vi.useRealTimers();
    await me(await idp.token()).expect(200);
    expect(times).toHaveLength(27);
  });
});
