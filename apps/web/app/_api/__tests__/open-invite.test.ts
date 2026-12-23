// @vitest-environment node
import { INVITE_ACCEPTED } from '@open-lms/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openInvite } from '../open-invite';

const API = 'http://api.test';
const OPEN = { organisationName: 'Northwind', email: 'ana@example.com', landing: '/admin' };
// Built here so no scanner reads it as a real secret.
const LINK_PART = ['abc', 'DEF', '123'].join('-');

function answering(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}
const through = (send: typeof fetch) => ({ baseUrl: API, fetch: send });
const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);

afterEach(() => errors.mockClear());

describe('opening an invite link', () => {
  it('asks the API with the link alone: nobody is signed in yet', async () => {
    const send = answering(200, OPEN);
    expect(await openInvite(LINK_PART, through(send))).toEqual({ kind: 'open', invite: OPEN });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${API}/invites/open/${LINK_PART}`);
    expect(new Headers(init.headers).has('authorization')).toBe(false);
    expect(init.cache).toBe('no-store');
  });

  it.each(['none', 'needs_password', 'ready'] as const)(
    'passes on that the sign-in account is "%s"',
    async (account) => {
      const answer = { ...OPEN, account };
      expect(await openInvite(LINK_PART, through(answering(200, answer)))).toEqual({
        kind: 'open',
        invite: answer,
      });
    },
  );

  it('says the person has already joined when the API says the link was accepted', async () => {
    const send = answering(404, { error: { code: 'not_found', details: [INVITE_ACCEPTED] } });
    expect(await openInvite(LINK_PART, through(send))).toEqual({ kind: 'joined' });
    expect(errors).not.toHaveBeenCalled();
  });

  it('keeps a link from reaching into another path', async () => {
    const send = answering(404, { error: { code: 'not_found' } });
    await openInvite('../me?x=1', through(send));
    expect((send.mock.calls[0] as unknown as [string])[0]).toBe(
      `${API}/invites/open/..%2Fme%3Fx%3D1`,
    );
  });

  it.each([
    ['a link the API does not know', 404, { error: { code: 'not_found' } }],
    ['a link the API refuses to read', 400, { error: { code: 'validation_failed' } }],
  ])('says %s is no longer valid', async (_what, status, body) => {
    expect(await openInvite(LINK_PART, through(answering(status, body)))).toEqual({
      kind: 'invalid',
    });
  });

  it.each([
    ['no link at all', ''],
    ['a link longer than any the API makes', 'a'.repeat(201)],
  ])('says %s is no longer valid without asking the API', async (_what, token) => {
    const send = answering(200, OPEN);
    expect(await openInvite(token, through(send))).toEqual({ kind: 'invalid' });
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['a server error', answering(500, { error: { code: 'internal' } })],
    ['a proxy page for 404', answering(404, '<html>')],
    ['an answer in a shape it cannot read', answering(200, { email: 'ana@example.com' })],
    [
      'no answer',
      vi.fn(async () => {
        throw new Error('down');
      }),
    ],
  ])('says it could not check after %s, never that the link is bad', async (_what, send) => {
    expect(await openInvite(LINK_PART, through(send as unknown as typeof fetch))).toEqual({
      kind: 'unavailable',
    });
  });

  it('says it could not check when the API address is not set', async () => {
    expect(await openInvite(LINK_PART, { baseUrl: null })).toEqual({ kind: 'unavailable' });
  });

  it('never logs the link', async () => {
    await openInvite(LINK_PART, through(answering(500, {})));
    await openInvite(LINK_PART, { baseUrl: null });
    expect(JSON.stringify(errors.mock.calls)).not.toContain(LINK_PART);
  });
});
