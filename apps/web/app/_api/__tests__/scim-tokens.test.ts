// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { ScimToken } from '@open-lms/contracts';
import { createScimToken, fetchScimTokens, revokeScimToken } from '../scim-tokens';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const TOKEN_ID = '7b2a1d63-9a1f-4e6f-8b68-3a2a9a1d1b02';
const TOKEN: ScimToken = {
  id: TOKEN_ID,
  label: 'Directory sync',
  createdAt: '2026-12-01T09:00:00.000Z',
  lastUsedAt: null,
  revokedAt: null,
};
const SECRET = 'scim_secret-value';
const PATH = 'http://api.test/admin/scim/tokens';

function answering(status: number, body?: unknown) {
  return vi.fn(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}
const session = (send: typeof fetch) => ({
  token: 'token-abc',
  baseUrl: 'http://api.test',
  fetch: send,
});
const request = (send: ReturnType<typeof answering>): [string | undefined, string, unknown] => {
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  return [init.method, url, init.body === undefined ? undefined : JSON.parse(String(init.body))];
};

describe('the account sync tokens API', () => {
  it('asks for every token', async () => {
    const send = answering(200, { items: [TOKEN] });
    const result = await fetchScimTokens(session(send));
    expect(request(send)).toEqual(['GET', PATH, undefined]);
    expect(result).toEqual({ ok: true, data: { items: [TOKEN] } });
  });

  it('never keeps a secret that a list should not hold', async () => {
    const send = answering(200, { items: [{ ...TOKEN, token: SECRET, tokenHash: 'abc' }] });
    const result = await fetchScimTokens(session(send));
    expect(JSON.stringify(result)).not.toContain(SECRET);
    expect(result).toEqual({ ok: true, data: { items: [TOKEN] } });
  });

  it('makes a token and gives back its secret', async () => {
    const send = answering(201, { ...TOKEN, token: SECRET });
    const result = await createScimToken({ label: 'Directory sync' }, session(send));
    expect(request(send)).toEqual(['POST', PATH, { label: 'Directory sync' }]);
    expect(result).toEqual({ ok: true, data: { ...TOKEN, token: SECRET } });
  });

  it('makes a token with no name', async () => {
    const send = answering(201, { ...TOKEN, label: null, token: SECRET });
    await createScimToken({}, session(send));
    expect(request(send)).toEqual(['POST', PATH, {}]);
  });

  it('says an answer with no secret could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(201, TOKEN);
    expect(await createScimToken({}, session(send))).toMatchObject({
      ok: false,
      kind: 'unreadable',
    });
  });

  it('revokes a token inside its own path, which the API answers with no body', async () => {
    const send = answering(204);
    expect(await revokeScimToken(TOKEN_ID, session(send))).toEqual({ ok: true, data: null });
    expect(request(send)).toEqual(['DELETE', `${PATH}/${TOKEN_ID}`, undefined]);
    await revokeScimToken('../me', session(send));
    expect((send.mock.calls[1] as unknown as [string])[0]).toBe(`${PATH}/..%2Fme`);
  });

  it('says a token that is gone was not found', async () => {
    const send = answering(404, { error: { code: 'not_found' } });
    expect(await revokeScimToken(TOKEN_ID, session(send))).toEqual({
      ok: false,
      kind: 'not_found',
    });
  });
});
