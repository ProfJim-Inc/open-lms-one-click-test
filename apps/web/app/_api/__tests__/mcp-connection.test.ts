import { expect, it, vi } from 'vitest';
import { readMcpConnection } from '../mcp-connection';

const url = 'https://learn.example.org/mcp';
const enabled = { enabled: true, url, providers: ['claude'] };
const disabled = { enabled: false, url: null, providers: [] };

function setup(body: unknown) {
  const send = vi.fn<typeof fetch>(async () => Response.json(body));
  const request = readMcpConnection({ token: 'example', baseUrl: 'https://api.test', fetch: send });
  return { send, request };
}

it.each([enabled, disabled])('reads the signed-in learner policy without caching', async (data) => {
  const { send, request } = setup(data);
  expect(await request).toEqual({ ok: true, data });
  expect(send).toHaveBeenCalledWith(
    'https://api.test/me/mcp-connection',
    expect.objectContaining({ method: 'GET', cache: 'no-store' }),
  );
});

it.each([
  { ...enabled, providers: [] },
  { ...enabled, providers: ['unknown'] },
  { ...enabled, url: 'javascript:alert(1)' },
  { ...disabled, url },
  { enabled: true, url },
])('rejects invalid or incomplete connection data', async (input) => {
  expect(await setup(input).request).toMatchObject({ ok: false, failure: { code: 'unexpected' } });
});
