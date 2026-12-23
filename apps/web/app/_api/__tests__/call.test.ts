import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { callApi, type ApiCall, type ApiCallContext } from '../call';

const Shape = z.object({ name: z.string() });
const CALL: ApiCall<{ name: string }> = { method: 'GET', path: '/thing', shape: Shape };
const BASE = 'http://api.test';
const TOKEN = 'abc.def';

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers });
const failure = (status: number, code: string, requestId = 'req-1'): Response =>
  json(status, { error: { code, message: 'api text that must not travel', requestId } });

function context(send: typeof fetch, over: Partial<ApiCallContext> = {}): ApiCallContext {
  return { token: TOKEN, baseUrl: BASE, fetch: send, ...over };
}
const answering = (response: Response) => vi.fn<typeof fetch>(async () => response);
const sentTo = (send: ReturnType<typeof answering>): [string, RequestInit] => {
  const [url, init] = send.mock.calls[0] ?? [];
  return [String(url), init ?? {}];
};

afterEach(() => vi.restoreAllMocks());

describe('a call that works', () => {
  it('hands back the answer in the agreed shape', async () => {
    const result = await callApi(CALL, context(answering(json(200, { name: 'a' }))));
    expect(result).toEqual({ ok: true, data: { name: 'a' } });
  });

  it('drops fields the shape does not name', async () => {
    const send = answering(json(200, { name: 'a', email: 'x@example.org' }));
    const result = await callApi(CALL, context(send));
    expect(result).toEqual({ ok: true, data: { name: 'a' } });
  });

  it('sends the token as a bearer header and never in the address', async () => {
    const send = answering(json(200, { name: 'a' }));
    await callApi(CALL, context(send));
    const [url, init] = sentTo(send);
    expect(new Headers(init.headers).get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(url).toBe(`${BASE}/thing`);
  });

  it('is never cached and gives up after a set time', async () => {
    const send = answering(json(200, { name: 'a' }));
    await callApi(CALL, context(send));
    const [, init] = sentTo(send);
    expect(init.cache).toBe('no-store');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('gives up after eight seconds, or the longer time a slow call asks for', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const send = answering(json(200, { name: 'a' }));
    await callApi(CALL, context(send));
    await callApi({ ...CALL, timeoutMs: 30_000 }, context(send));
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([8000, 30_000]);
    timeout.mockRestore();
  });

  it('adds only the query values that are set', async () => {
    const send = answering(json(200, { name: 'a' }));
    await callApi({ ...CALL, query: { cursor: 'a b', limit: undefined } }, context(send));
    expect(sentTo(send)[0]).toBe(`${BASE}/thing?cursor=a+b`);
  });

  it('sends a body as JSON', async () => {
    const send = answering(json(200, { name: 'a' }));
    await callApi({ ...CALL, method: 'POST', body: { n: 1 } }, context(send));
    const [, init] = sentTo(send);
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"n":1}');
    expect(new Headers(init.headers).get('content-type')).toBe('application/json');
  });

  it('sends no body and no content type when there is nothing to send', async () => {
    const send = answering(json(200, { name: 'a' }));
    await callApi({ ...CALL, method: 'POST' }, context(send));
    const [, init] = sentTo(send);
    expect(init.body).toBeUndefined();
    expect(new Headers(init.headers).has('content-type')).toBe(false);
  });
});

describe('a call that cannot be made', () => {
  it('answers "signed out" without calling when there is no token', async () => {
    const send = answering(json(200, { name: 'a' }));
    const result = await callApi(CALL, context(send, { token: null }));
    expect(result).toEqual({
      ok: false,
      failure: { code: 'unauthenticated', status: 401, requestId: null },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('does not call it signed out when the sign-in only could not be renewed', async () => {
    const send = answering(json(200, { name: 'a' }));
    const result = await callApi(CALL, context(send, { token: null, renewalPending: true }));
    expect(result).toEqual({
      ok: false,
      failure: { code: 'auth_unavailable', status: 503, requestId: null },
    });
  });

  it('answers "unexpected" without calling when the API address is not set', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(json(200, { name: 'a' }));
    const result = await callApi(CALL, context(send, { baseUrl: null }));
    expect(result).toMatchObject({ ok: false, failure: { code: 'unexpected' } });
    expect(send).not.toHaveBeenCalled();
  });

  it('answers "unreachable" when no answer comes', async () => {
    const send = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    const result = await callApi(CALL, context(send));
    expect(result).toEqual({
      ok: false,
      failure: { code: 'unreachable', status: 0, requestId: null },
    });
  });
});

describe('a call the API refuses', () => {
  it.each([
    [401, 'unauthenticated'],
    [403, 'not_enrolled'],
    [403, 'deactivated'],
    [404, 'not_found'],
    [409, 'course_not_published'],
    [409, 'conflict'],
    [400, 'validation_failed'],
    [503, 'auth_unavailable'],
    [500, 'internal'],
  ])('keeps the status %i and the code %s', async (status, code) => {
    const result = await callApi(CALL, context(answering(failure(status, code))));
    expect(result).toEqual({ ok: false, failure: { code, status, requestId: 'req-1' } });
  });

  it('never passes on the text the API wrote', async () => {
    const result = await callApi(CALL, context(answering(failure(409, 'conflict'))));
    expect(JSON.stringify(result)).not.toContain('api text');
  });

  it('calls a code this build does not know "unexpected"', async () => {
    const result = await callApi(CALL, context(answering(failure(418, 'teapot'))));
    expect(result).toEqual({
      ok: false,
      failure: { code: 'unexpected', status: 418, requestId: 'req-1' },
    });
  });

  it('does not read an inherited object member as a code', async () => {
    const result = await callApi(CALL, context(answering(failure(400, 'toString'))));
    expect(result).toMatchObject({ failure: { code: 'unexpected' } });
  });

  it('calls a failure with no readable body "unexpected", with the header reference', async () => {
    const response = new Response('<html>', { status: 502, headers: { 'x-request-id': 'edge-9' } });
    const result = await callApi(CALL, context(answering(response)));
    expect(result).toEqual({
      ok: false,
      failure: { code: 'unexpected', status: 502, requestId: 'edge-9' },
    });
  });

  it('shows no reference that is not a short run of plain characters', async () => {
    const result = await callApi(
      CALL,
      context(answering(failure(500, 'internal', '<script>alert(1)</script>'))),
    );
    expect(result).toMatchObject({ failure: { requestId: null } });
  });
});

describe('an answer in the wrong shape', () => {
  it('is "unexpected", not data', async () => {
    const response = json(200, { name: 7 }, { 'x-request-id': 'req-2' });
    const result = await callApi(CALL, context(answering(response)));
    expect(result).toEqual({
      ok: false,
      failure: { code: 'unexpected', status: 200, requestId: 'req-2' },
    });
  });

  it('is "unexpected" when it is not JSON at all', async () => {
    const result = await callApi(CALL, context(answering(new Response('ok', { status: 200 }))));
    expect(result).toMatchObject({ ok: false, failure: { code: 'unexpected', status: 200 } });
  });
});

describe('what the API refused', () => {
  const refused = (details: unknown): Response =>
    json(400, { error: { code: 'validation_failed', message: 'api text', details } });

  it('is named by its path, without the API’s words about it', async () => {
    const send = answering(
      refused([{ path: 'body.email', message: 'someone@example.org is not' }]),
    );
    const result = await callApi(CALL, context(send));
    expect(result).toMatchObject({ failure: { code: 'validation_failed', paths: ['body.email'] } });
    expect(JSON.stringify(result)).not.toContain('example.org');
  });

  it('is left out when the answer does not say it readably', async () => {
    const result = await callApi(CALL, context(answering(refused('all of it'))));
    expect(result).toEqual({
      ok: false,
      failure: { code: 'validation_failed', status: 400, requestId: null },
    });
  });
});
