import { describe, expect, it, vi } from 'vitest';
import type { ApiCallContext } from '../call';
import { changeMyName, readMyName } from '../my-name';

function api(body: unknown, status = 200) {
  const send = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  const context: ApiCallContext = { token: 'abc', baseUrl: 'http://api.test', fetch: send };
  return { send, context };
}
const NAME = { displayName: 'Li Wei', canChange: true };

describe('my name', () => {
  it('is read from the one address that means the caller', async () => {
    const { send, context } = api(NAME);
    expect(await readMyName(context)).toEqual({ ok: true, data: NAME });
    expect(send.mock.calls[0]?.[0]).toBe('http://api.test/me/name');
  });

  it('is changed with the trimmed name', async () => {
    const { send, context } = api(NAME);
    expect(await changeMyName({ displayName: ' Li Wei ' }, context)).toMatchObject({ ok: true });
    const [url, init] = send.mock.calls[0] ?? [];
    expect([url, init?.method, init?.body]).toEqual([
      'http://api.test/me/name',
      'PUT',
      '{"displayName":"Li Wei"}',
    ]);
  });

  it.each([
    ['an empty name', { displayName: ' ' }],
    ['a name that is too long', { displayName: 'a'.repeat(201) }],
    ['anything beside the name', { displayName: 'Li Wei', email: 'new@example.org' }],
    ['something that is no change', null],
  ])('never sends %s', async (_what, input) => {
    const { send, context } = api(NAME);
    expect(await changeMyName(input, context)).toMatchObject({
      ok: false,
      failure: { code: 'validation_failed', status: 400 },
    });
    expect(send).not.toHaveBeenCalled();
  });
});
