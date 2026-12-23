import { describe, expect, it, vi } from 'vitest';
import { AccountsFault } from '../fault.js';
import { fetchHttp } from '../http.js';

const answer = (status: number, body = '', headers: Record<string, string> = {}): Response =>
  new Response(status === 204 ? null : body, { status, headers });
const faultOf = async (run: Promise<unknown>): Promise<AccountsFault> => {
  const err = await run.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  if (!(err instanceof AccountsFault)) {
    throw new Error('no fault was thrown');
  }
  return err;
};
const ASKED = { method: 'GET', url: 'http://keycloak:8080/admin/realms/lms/users' } as const;

describe('fetchHttp', () => {
  it('sends the method, address, headers and body, and follows no redirect', async () => {
    const send = vi.fn(() => Promise.resolve(answer(200, '[]')));
    const http = fetchHttp({ fetch: send });

    await http({
      method: 'POST',
      url: 'http://keycloak:8080/x',
      headers: { authorization: 'Bearer t' },
      body: '{"a":1}',
    });

    expect(send).toHaveBeenCalledWith('http://keycloak:8080/x', {
      method: 'POST',
      headers: { authorization: 'Bearer t' },
      body: '{"a":1}',
      redirect: 'error',
      signal: expect.any(AbortSignal),
    });
  });

  it('answers the status and the body read as JSON', async () => {
    const http = fetchHttp({ fetch: () => Promise.resolve(answer(200, '[{"id":"u1"}]')) });

    expect(await http(ASKED)).toEqual({ status: 200, body: [{ id: 'u1' }] });
  });

  it.each([
    ['an empty body', answer(201)],
    ['no body at all', answer(204)],
    ['a body that is not JSON', answer(502, '<html>Bad gateway</html>')],
  ])('answers the status alone for %s', async (_what, response) => {
    const http = fetchHttp({ fetch: () => Promise.resolve(response) });

    expect(await http(ASKED)).toEqual({ status: response.status, body: undefined });
  });

  it('gives up after its time, and says only that', async () => {
    const never = (_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
      });
    const http = fetchHttp({ fetch: never, timeoutMs: 20 });

    const fault = await faultOf(http(ASKED));

    expect(fault.message).toBe('the sign-in server did not answer in time');
    expect(fault.reason).toBe('timeout');
  });

  it('says only that the request failed when the network does, and keeps no cause', async () => {
    const down = () =>
      Promise.reject(new TypeError('fetch failed: connect ECONNREFUSED ada@example.org'));
    const http = fetchHttp({ fetch: down });

    const fault = await faultOf(http(ASKED));

    expect(fault.message).toBe('the sign-in server could not be reached');
    expect(fault.reason).toBe('unreachable');
    expect(fault.cause).toBeUndefined();
  });

  it('waits five seconds unless told otherwise', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const http = fetchHttp({ fetch: () => Promise.resolve(answer(200, '{}')) });

    await http(ASKED);

    expect(timeout).toHaveBeenCalledWith(5000);
    timeout.mockRestore();
  });
});
