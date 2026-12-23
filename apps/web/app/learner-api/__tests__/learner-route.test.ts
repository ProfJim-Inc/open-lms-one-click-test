import { describe, expect, it, vi } from 'vitest';
import type { ApiResult } from '../../_api/call';
import { isSameOrigin, learnerRoute } from '../learner-route';

const SITE = 'https://lms.example.org';
const URL_ = `${SITE}/learner-api/me/thing`;
type Headers_ = Record<string, string>;

function request(method: string, headers: Headers_ = {}, body?: string): Request {
  return new Request(URL_, { method, headers: { host: 'lms.example.org', ...headers }, body });
}
const sameOrigin = (method = 'POST', headers: Headers_ = {}, body?: string): Request =>
  request(method, { 'sec-fetch-site': 'same-origin', ...headers }, body);
const params = <P>(value: P) => ({ params: Promise.resolve(value) });
const ok = async (): Promise<ApiResult<{ n: number }>> => ({ ok: true, data: { n: 1 } });

describe('which requests a learner route accepts', () => {
  it.each<[string, string, Headers_, boolean]>([
    ['a same-origin fetch', 'POST', { 'sec-fetch-site': 'same-origin' }, true],
    ['another site', 'POST', { 'sec-fetch-site': 'cross-site' }, false],
    ['a sister subdomain', 'POST', { 'sec-fetch-site': 'same-site' }, false],
    ['a typed address or bookmark', 'POST', { 'sec-fetch-site': 'none' }, false],
    [
      'another site that also claims our origin',
      'POST',
      { 'sec-fetch-site': 'cross-site', origin: SITE },
      false,
    ],
    ['an older browser posting from our origin', 'POST', { origin: SITE }, true],
    [
      'an older browser posting from another origin',
      'POST',
      { origin: 'https://evil.example' },
      false,
    ],
    ['a post that says nothing about where it is from', 'POST', {}, false],
    ['an origin that is not an address', 'POST', { origin: 'null' }, false],
    [
      'our origin behind a proxy that forwards the host',
      'POST',
      { host: 'web:3000', 'x-forwarded-host': 'lms.example.org', origin: SITE },
      true,
    ],
    ['an older browser reading a list', 'GET', {}, true],
    ['another site reading a list', 'GET', { 'sec-fetch-site': 'cross-site' }, false],
  ])('%s: %s %j is accepted: %s', (_name, method, headers, accepted) => {
    expect(isSameOrigin(request(method, headers))).toBe(accepted);
  });
});

describe('a learner route', () => {
  it('answers with the data and is never stored', async () => {
    const response = await learnerRoute(ok)(sameOrigin(), params({}));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ n: 1 });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('may not be read by another site or guessed to be a script', async () => {
    const response = await learnerRoute(ok)(sameOrigin(), params({}));
    expect(response.headers.get('cross-origin-resource-policy')).toBe('same-origin');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('refuses a request from elsewhere without running anything', async () => {
    const run = vi.fn(ok);
    const response = await learnerRoute(run)(
      request('POST', { 'sec-fetch-site': 'cross-site' }),
      params({}),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: { code: 'forbidden', requestId: null } });
    expect(run).not.toHaveBeenCalled();
  });

  it('hands the address parts and the JSON body to the call', async () => {
    const run = vi.fn((_input: unknown) => ok());
    const sent = sameOrigin('POST', { 'content-type': 'application/json' }, '{"a":1}');
    await learnerRoute(run, { body: true })(sent, params({ id: 'x' }));
    expect(run.mock.calls[0]?.[0]).toEqual({ params: { id: 'x' }, body: { a: 1 } });
  });

  it.each([
    ['is not JSON', { 'content-type': 'application/json' }, '{nope'],
    ['is not sent as JSON', { 'content-type': 'text/plain' }, '{"a":1}'],
  ])('refuses a body that %s', async (_name, headers, body) => {
    const run = vi.fn(ok);
    const response = await learnerRoute(run, { body: true })(
      sameOrigin('POST', headers, body),
      params({}),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'validation_failed', requestId: null },
    });
    expect(run).not.toHaveBeenCalled();
  });

  it.each<[string, number, number]>([
    ['not_enrolled', 403, 403],
    ['course_not_published', 409, 409],
    ['unauthenticated', 401, 401],
    ['internal', 500, 500],
    ['unreachable', 0, 504],
    ['unexpected', 200, 502],
    ['unexpected', 0, 502],
  ])(
    'passes on the code %s (API status %i) as HTTP %i with the reference',
    async (code, status, http) => {
      const failing = async (): Promise<ApiResult<never>> => ({
        ok: false,
        failure: { code: code as 'internal', status, requestId: 'req-3' },
      });
      const response = await learnerRoute(failing)(sameOrigin(), params({}));
      expect(response.status).toBe(http);
      expect(await response.json()).toEqual({ error: { code, requestId: 'req-3' } });
      expect(response.headers.get('cache-control')).toBe('no-store');
    },
  );

  it('passes on what the API named only on a route that asks for it', async () => {
    const failing = async (): Promise<ApiResult<never>> => ({
      ok: false,
      failure: { code: 'package_refused', status: 422, requestId: null, paths: ['no_manifest'] },
    });
    const error = { code: 'package_refused', requestId: null };
    const silent = await learnerRoute(failing)(sameOrigin(), params({}));
    expect(await silent.json()).toEqual({ error });
    const telling = await learnerRoute(failing, { paths: true })(sameOrigin(), params({}));
    expect(telling.status).toBe(422);
    expect(await telling.json()).toEqual({ error: { ...error, paths: ['no_manifest'] } });
  });

  it('answers 500 with no detail when the call throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const throwing = async (): Promise<ApiResult<never>> => {
      throw new Error('token abc leaked?');
    };
    const response = await learnerRoute(throwing)(sameOrigin(), params({}));
    expect(response.status).toBe(500);
    expect(await response.text()).toBe('{"error":{"code":"unexpected","requestId":null}}');
  });
});
