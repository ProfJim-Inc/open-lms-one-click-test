import { describe, expect, it, vi } from 'vitest';
import { connection } from '../../../test/connections';
import type { ApiCallContext } from '../call';
import {
  finishConnection,
  listMyConnections,
  removeConnection,
  startConnection,
} from '../connections';

const BASE = 'http://api.test';
function api(body: unknown, status = 200) {
  const payload = body === null ? null : JSON.stringify(body);
  const send = vi.fn<typeof fetch>(async () => new Response(payload, { status }));
  const context: ApiCallContext = { token: 'abc', baseUrl: BASE, fetch: send };
  const sent = () => {
    const [url, init] = send.mock.calls[0] ?? [];
    return [init?.method, String(url), init?.body];
  };
  return { send, context, sent };
}
const refusal = { error: { code: 'not_found' } };

describe('my connections, as the web server asks for them', () => {
  it('lists them', async () => {
    const { context, sent } = api({ items: [connection()] });
    expect(await listMyConnections(context)).toEqual({ ok: true, data: { items: [connection()] } });
    expect(sent()).toEqual(['GET', `${BASE}/me/connectors`, undefined]);
  });

  it('has none when the install has connectors turned off', async () => {
    const { context } = api(refusal, 404);
    expect(await listMyConnections(context)).toEqual({ ok: true, data: { items: [] } });
  });

  it('starts a sign-in, finishes it and disconnects', async () => {
    const url = 'https://accounts.example.test/sign-in';
    const start = api({ url });
    expect(await startConnection('google_drive', start.context)).toEqual({
      ok: true,
      data: { url },
    });
    expect(start.sent()[1]).toBe(`${BASE}/me/connectors/google_drive/sign-in`);
    const finish = api({ provider: 'google_drive', name: 'Google Drive' });
    await finishConnection({ state: 's', code: 'c' }, finish.context);
    expect(finish.sent()).toEqual([
      'POST',
      `${BASE}/me/connectors/finish`,
      '{"state":"s","code":"c"}',
    ]);
    const remove = api(null, 204);
    expect(await removeConnection('google_drive', remove.context)).toEqual({
      ok: true,
      data: null,
    });
    expect(remove.sent()[0]).toBe('DELETE');
  });

  it.each(['../courses', 'a/b', '', 'Google'])('never puts %j in an address', async (provider) => {
    const { context, send } = api(refusal, 404);
    expect(await startConnection(provider, context)).toMatchObject({ ok: false });
    expect(await removeConnection(provider, context)).toMatchObject({ ok: false });
    expect(send).not.toHaveBeenCalled();
  });

  it('does not pass on an answer that is not a state and a code', async () => {
    const { context, send } = api({});
    expect(await finishConnection({ state: 's' }, context)).toMatchObject({
      ok: false,
      failure: { code: 'validation_failed' },
    });
    expect(send).not.toHaveBeenCalled();
  });
});
