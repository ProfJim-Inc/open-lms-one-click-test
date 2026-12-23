// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { callAdminApi, type ApiResult } from '../admin-call';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const BASE = 'http://api.test';
const Thing = z.object({ name: z.string() });
type Thing = z.infer<typeof Thing>;

function answering(status: number, body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return vi.fn(async () => new Response(text, { status, headers }));
}

const failure = (code: string, details?: { path: string; message: string }[]) => ({
  error: { code, message: `SECRET detail about ${code}`, details, requestId: 'req-1' },
});

interface Asked {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string | null;
}

const ask = (send: typeof fetch, asked: Asked = {}): Promise<ApiResult<Thing>> =>
  callAdminApi(
    { path: '/things/1', shape: Thing, method: asked.method, body: asked.body },
    { token: asked.token === undefined ? 'token-abc' : asked.token, baseUrl: BASE, fetch: send },
  );

const sent = (send: ReturnType<typeof answering>): [string, RequestInit] =>
  send.mock.calls[0] as unknown as [string, RequestInit];

afterEach(() => vi.restoreAllMocks());

describe('callAdminApi: the request', () => {
  it('does not call the API without a token, and reports signed out', async () => {
    const send = answering(200, { name: 'a' });
    expect(await ask(send, { token: null })).toEqual({ ok: false, kind: 'signed_out' });
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a generic error, without calling anything, when the API address is not set', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(200, { name: 'a' });
    const result = await callAdminApi(
      { path: '/things/1', shape: Thing },
      { token: 'token-abc', baseUrl: null, fetch: send },
    );
    expect(result).toEqual({ ok: false, kind: 'error', requestId: null });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends the token as a bearer token to the path under the API address', async () => {
    const send = answering(200, { name: 'a' });
    await ask(send);
    const [url, init] = sent(send);
    expect(url).toBe('http://api.test/things/1');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer token-abc');
  });

  it('reads with GET and no body unless told otherwise', async () => {
    const send = answering(200, { name: 'a' });
    await ask(send);
    const [, init] = sent(send);
    expect([init.method, init.body]).toEqual(['GET', undefined]);
  });

  it('sends a body as JSON, and says so', async () => {
    const send = answering(200, { name: 'a' });
    await ask(send, { method: 'POST', body: { name: 'b' } });
    const [, init] = sent(send);
    expect(init.body).toBe('{"name":"b"}');
    expect(new Headers(init.headers).get('content-type')).toBe('application/json');
  });

  it('never lets an answer be cached between people', async () => {
    const send = answering(200, { name: 'a' });
    await ask(send);
    expect(sent(send)[1].cache).toBe('no-store');
  });

  it('gives up after eight seconds', async () => {
    const limit = vi.spyOn(AbortSignal, 'timeout');
    const send = answering(200, { name: 'a' });
    await ask(send);
    expect(limit).toHaveBeenCalledWith(8000);
    expect(sent(send)[1].signal).toBe(limit.mock.results[0]?.value);
    limit.mockRestore();
  });
});

describe('callAdminApi: a good answer', () => {
  it('returns the data, read through the shape', async () => {
    const result = await ask(answering(200, { name: 'a', extra: 'dropped' }));
    expect(result).toEqual({ ok: true, data: { name: 'a' } });
  });

  it('accepts 201 for something made', async () => {
    expect(await ask(answering(201, { name: 'a' }))).toEqual({ ok: true, data: { name: 'a' } });
  });

  it('says a yes could not be read, with the reference, when it does not fit the shape', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await ask(answering(200, { name: 7 }, { 'x-request-id': 'req-9' }));
    expect(result).toEqual({ ok: false, kind: 'unreadable', requestId: 'req-9' });
  });

  it('says a yes could not be read when it is not JSON', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await ask(answering(200, '<html>'));
    expect(result).toEqual({ ok: false, kind: 'unreadable', requestId: null });
  });
});

describe('callAdminApi: a refusal', () => {
  it.each<[number, string, object]>([
    [401, 'unauthenticated', { kind: 'signed_out' }],
    [403, 'forbidden', { kind: 'forbidden' }],
    [403, 'not_registered', { kind: 'account', state: 'not_registered' }],
    [403, 'email_not_verified', { kind: 'account', state: 'email_not_verified' }],
    [403, 'deactivated', { kind: 'account', state: 'deactivated' }],
    [404, 'not_found', { kind: 'not_found' }],
    [409, 'conflict', { kind: 'conflict' }],
    [400, 'query_too_broad', { kind: 'too_broad' }],
    [503, 'auth_unavailable', { kind: 'unavailable', reason: 'auth' }],
  ])('turns %i %s into its own kind', async (status, code, expected) => {
    expect(await ask(answering(status, failure(code)))).toEqual({ ok: false, ...expected });
  });

  it('names what a conflict is about, never its text', async () => {
    const details = [
      { path: 'children', message: 'SECRET Units directly under it: 3' },
      { path: 'body.name', message: 'This name is taken' },
    ];
    const result = await ask(answering(409, failure('conflict', details)));
    expect(result).toEqual({ ok: false, kind: 'conflict', paths: ['children', 'body.name'] });
  });

  it('names the fields a validation failure is about, never its text', async () => {
    const details = [
      { path: 'body.email', message: 'SECRET someone@example.org is not an email' },
      { path: 'body.displayName', message: 'Too long' },
    ];
    const result = await ask(answering(400, failure('validation_failed', details)));
    expect(result).toEqual({
      ok: false,
      kind: 'invalid',
      paths: ['body.email', 'body.displayName'],
    });
  });

  it('names the field a conflict is about, never its text', async () => {
    const details = [{ path: 'body.name', message: 'SECRET another group has this name' }];
    const result = await ask(answering(409, failure('conflict', details)));
    expect(result).toEqual({ ok: false, kind: 'conflict', paths: ['body.name'] });
  });

  it('reports a validation failure with no details as one about nothing in particular', async () => {
    const result = await ask(answering(400, failure('validation_failed')));
    expect(result).toEqual({ ok: false, kind: 'invalid', paths: [] });
  });

  it.each([
    [500, 'internal'],
    [400, 'bad_json'],
    [413, 'payload_too_large'],
    [403, 'constructor'],
    [418, 'teapot'],
    [409, 'forbidden'],
    [403, 'conflict'],
    [500, 'query_too_broad'],
    [500, 'not_found'],
  ])('reports %i %s as an error with the reference', async (status, code) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await ask(answering(status, failure(code)));
    expect(result).toEqual({ ok: false, kind: 'error', requestId: 'req-1' });
  });

  it('takes the reference from the header when the body has none', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await ask(answering(502, 'Bad gateway', { 'x-request-id': 'req-7' }));
    expect(result).toEqual({ ok: false, kind: 'error', requestId: 'req-7' });
  });

  it('drops a reference that is not safe to show', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const body = { error: { code: 'internal', message: 'x', requestId: '<script>' } };
    expect(await ask(answering(500, body))).toEqual({ ok: false, kind: 'error', requestId: null });
  });

  it('never passes the API’s own words on', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const results = await Promise.all(
      [403, 404, 409, 500].map((status) => ask(answering(status, failure('forbidden')))),
    );
    expect(JSON.stringify(results)).not.toContain('SECRET');
  });

  it('logs an unexpected answer by status and reference only', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await ask(answering(500, failure('internal')));
    expect(JSON.stringify(log.mock.calls)).toContain('500');
    expect(JSON.stringify(log.mock.calls)).not.toContain('SECRET');
  });

  it('leaves the path out of the log, since it can hold a search', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await callAdminApi(
      { path: '/people?q=ann.smith%40example.org', shape: Thing },
      { token: 'token-abc', baseUrl: BASE, fetch: answering(500, failure('internal')) },
    );
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/people|ann\.smith/);
  });
});

describe('callAdminApi: no answer', () => {
  it('reports the server as unreachable when the request fails', async () => {
    const send = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await ask(send)).toEqual({ ok: false, kind: 'unavailable', reason: 'network' });
  });

  it('reports the server as unreachable when the time limit passes', async () => {
    const send = vi.fn(async () => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    expect(await ask(send)).toEqual({ ok: false, kind: 'unavailable', reason: 'network' });
  });
});
