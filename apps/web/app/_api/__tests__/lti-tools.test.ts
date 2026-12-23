// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { anLtiTool, TOOL_ID } from '../../../test/outside-tools';
import {
  changeLtiTool,
  createLtiTool,
  fetchLtiTools,
  fetchToolChoices,
  removeLtiTool,
  testLtiTool,
} from '../lti-tools';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const PATH = 'http://api.test/admin/lti/tools';

function answering(status: number, body?: unknown) {
  return vi.fn(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}
const refusing = (status: number, code: string) =>
  answering(status, { error: { code, message: 'not for the page' } });
const session = (send: typeof fetch) => ({
  token: 'token-abc',
  baseUrl: 'http://api.test',
  fetch: send,
});
const request = (send: ReturnType<typeof answering>): [string | undefined, string, unknown] => {
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  return [init.method, url, init.body === undefined ? undefined : JSON.parse(String(init.body))];
};

describe('the outside tools API', () => {
  it('reads every tool, and whether people are named to them', async () => {
    const list = { items: [anLtiTool()], sharesPersonData: false };
    const send = answering(200, list);
    expect(await fetchLtiTools(session(send))).toEqual({ ok: true, data: list });
    expect(request(send)).toEqual(['GET', PATH, undefined]);
  });

  it('tells a server without outside tools from one that fails', async () => {
    const off = await fetchLtiTools(session(refusing(503, 'lti_unavailable')));
    expect(off).toEqual({ ok: false, kind: 'off' });
    const signIn = await fetchLtiTools(session(refusing(503, 'auth_unavailable')));
    expect(signIn).toEqual({ ok: false, kind: 'unavailable', reason: 'auth' });
  });

  it('adds, changes and removes one', async () => {
    const { name, loginUrl, redirectUris, targetLinkUri, key, custom, allowedFields } = anLtiTool();
    const body = { name, loginUrl, redirectUris, targetLinkUri, custom, allowedFields };
    const input = {
      ...body,
      key: { kind: 'jwks_url' as const, url: (key as { url: string }).url },
    };
    const add = answering(201, anLtiTool());
    expect(await createLtiTool(input, session(add))).toEqual({ ok: true, data: anLtiTool() });
    expect(request(add)).toEqual(['POST', PATH, input]);
    const change = answering(200, anLtiTool({ name: 'Coach' }));
    await changeLtiTool(TOOL_ID, { name: 'Coach' }, session(change));
    expect(request(change)).toEqual(['PATCH', `${PATH}/${TOOL_ID}`, { name: 'Coach' }]);
    const remove = answering(204);
    expect(await removeLtiTool(TOOL_ID, session(remove))).toEqual({ ok: true, data: null });
    expect(request(remove)).toEqual(['DELETE', `${PATH}/${TOOL_ID}`, undefined]);
  });

  it('gives a course author the names alone', async () => {
    const send = answering(200, { items: [anLtiTool()] });
    const items = [{ id: TOOL_ID, name: 'Practice coach' }];
    expect(await fetchToolChoices(session(send))).toEqual({ ok: true, data: { items } });
    expect(request(send)).toEqual(['GET', 'http://api.test/lti-tools', undefined]);
  });

  it('has a tool tested, and says when that was asked too often', async () => {
    const check = { login: 'answers', key: 'usable' };
    const send = answering(200, check);
    expect(await testLtiTool(TOOL_ID, session(send))).toEqual({ ok: true, data: check });
    expect(request(send)).toEqual(['POST', `${PATH}/${TOOL_ID}/test`, undefined]);
    const often = await testLtiTool(TOOL_ID, session(refusing(429, 'too_many_requests')));
    expect(often).toEqual({ ok: false, kind: 'too_many' });
  });
});
