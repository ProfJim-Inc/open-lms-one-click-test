// @vitest-environment node
import { INVITE_ACCEPTED } from '@open-lms/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendInvitePassword } from '../invite-password';

const API = 'http://api.test';
// Built here so no scanner reads them as real secrets.
const LINK_PART = ['abc', 'DEF', '123'].join('-');
const TYPED = ['harbour', 'Quay', '2026'].join('-');
const SET = { account: 'ready' };

function answering(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}
const refusing = (status: number, code: string, details?: unknown) =>
  answering(status, { error: { code, message: 'not for the page', details } });
const through = (send: unknown) => ({ baseUrl: API, fetch: send as typeof fetch });
const ask = (send: unknown, token = LINK_PART) => sendInvitePassword(token, TYPED, through(send));
const logs = (['error', 'warn', 'info', 'log'] as const).map((level) =>
  vi.spyOn(console, level).mockImplementation(() => undefined),
);

afterEach(() => logs.forEach((log) => log.mockClear()));

describe('sending a first password to the API', () => {
  it('posts it in the body, for the link alone: nobody is signed in yet', async () => {
    const send = answering(200, SET);
    expect(await ask(send)).toEqual({ kind: 'set' });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${API}/invites/open/${LINK_PART}/password`);
    expect(url).not.toContain(TYPED);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ password: TYPED });
    const headers = new Headers(init.headers);
    expect(headers.get('content-type')).toBe('application/json');
    expect(headers.has('authorization')).toBe(false);
    expect(init.cache).toBe('no-store');
  });

  it('keeps a link from reaching into another path', async () => {
    const send = answering(200, SET);
    await ask(send, '../me?x=1');
    expect((send.mock.calls[0] as unknown as [string])[0]).toBe(
      `${API}/invites/open/..%2Fme%3Fx%3D1/password`,
    );
  });

  it.each([
    ['no link at all', ''],
    ['a link longer than any the API makes', 'a'.repeat(201)],
  ])('says the link is gone for %s, without asking the API', async (_what, token) => {
    const send = answering(200, SET);
    expect(await ask(send, token)).toEqual({ kind: 'link_gone' });
    expect(send).not.toHaveBeenCalled();
  });
});

describe('what the API said about a first password', () => {
  it('passes on its own line for a password its rules refuse', async () => {
    const details = [{ path: 'body.password', message: 'Use at least one number.' }];
    expect(await ask(refusing(400, 'validation_failed', details))).toEqual({
      kind: 'refused',
      message: 'Use at least one number.',
    });
  });

  it.each([
    ['says nothing', ''],
    ['says more than a line under a field holds', 'x'.repeat(301)],
  ])('passes on no line when the API %s', async (_what, message) => {
    const details = [{ path: 'body.password', message }];
    expect(await ask(refusing(400, 'validation_failed', details))).toEqual({
      kind: 'refused',
      message: null,
    });
  });

  it.each([
    ['a link that stopped working', refusing(404, 'not_found')],
    [
      'a link it cannot read',
      refusing(400, 'validation_failed', [{ path: 'params.token', message: 'Invalid input' }]),
    ],
  ])('says the link is gone after %s', async (_what, send) => {
    expect(await ask(send)).toEqual({ kind: 'link_gone' });
  });

  it('says the person has already joined when the link was accepted meanwhile', async () => {
    expect(await ask(refusing(404, 'not_found', [INVITE_ACCEPTED]))).toEqual({ kind: 'joined' });
  });

  it('says a password exists when the account is ready', async () => {
    const send = refusing(409, 'conflict', [{ path: 'account', message: 'ready' }]);
    expect(await ask(send)).toEqual({ kind: 'has_password' });
  });

  it.each([
    ['says no account is waiting', [{ path: 'account', message: 'none' }]],
    ['does not say why', undefined],
  ])('says there is no password to create when a conflict %s', async (_what, details) => {
    expect(await ask(refusing(409, 'conflict', details))).toEqual({ kind: 'no_account' });
  });

  it('says to wait after too many tries', async () => {
    expect(await ask(refusing(429, 'too_many_requests'))).toEqual({ kind: 'wait' });
  });

  it.each([
    ['the sign-in server did not answer', refusing(503, 'auth_unavailable')],
    ['a server error', refusing(500, 'internal')],
    ['a proxy page for 404', answering(404, '<html>')],
    ['an answer in a shape it cannot read', answering(200, { account: 'none' })],
    [
      'no answer',
      vi.fn(async () => {
        throw new Error('down');
      }),
    ],
  ])('says nothing is known after %s', async (_what, send) => {
    expect(await ask(send)).toEqual({ kind: 'unavailable' });
  });

  it('says nothing is known when the API address is not set', async () => {
    expect(await sendInvitePassword(LINK_PART, TYPED, { baseUrl: null })).toEqual({
      kind: 'unavailable',
    });
  });

  it('never logs the password or the link, however it ends', async () => {
    await ask(answering(200, SET));
    await ask(refusing(500, 'internal'));
    await ask(refusing(400, 'validation_failed', [{ path: 'body.password', message: TYPED }]));
    await sendInvitePassword(LINK_PART, TYPED, { baseUrl: null });
    const said = JSON.stringify(logs.map((log) => log.mock.calls));
    expect(said).not.toContain(TYPED);
    expect(said).not.toContain(LINK_PART);
  });
});
