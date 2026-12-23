// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { aPerson } from '../../../test/people';
import { cancelInvite, fetchMailStatus, resendInvite, sendInvites } from '../invites';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const ID = aPerson().id;
const AT = '2026-12-21T10:00:00.000Z';
const NEXT = '2026-12-21T10:01:00.000Z';
const LINK = 'https://lms.test/invite/abc';
const API = 'http://api.test';

function answering(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}
const session = (send: typeof fetch) => ({ token: 'token-abc', baseUrl: API, fetch: send });
const request = (send: ReturnType<typeof answering>): [string | undefined, string, unknown] => {
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  return [init.method, url, init.body === undefined ? undefined : JSON.parse(String(init.body))];
};
const failing = (status: number, code: string) =>
  answering(status, { error: { code, message: 'x', requestId: 'req-1' } });

describe('the invites API', () => {
  it('sends the addresses, the role and the team in one request', async () => {
    const results = [{ email: 'ana@example.com', outcome: 'invited', personId: ID, mail: 'sent' }];
    const send = answering(200, { results });
    const body = { emails: ['ana@example.com'], role: 'manager' as const, unitId: ID };
    expect(await sendInvites(body, session(send))).toEqual({ ok: true, data: { results } });
    expect(request(send)).toEqual(['POST', `${API}/invites`, body]);
  });

  it('says an answer with an outcome it does not know could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(200, { results: [{ email: 'ana@example.com', outcome: 'queued' }] });
    expect(await sendInvites({ emails: ['ana@example.com'] }, session(send))).toMatchObject({
      ok: false,
      kind: 'unreadable',
    });
  });

  it('asks for a new link for one person, inside their own path', async () => {
    const answer = { mail: 'not_configured', link: LINK, sentAt: AT, nextResendAt: NEXT };
    const send = answering(200, answer);
    expect(await resendInvite(ID, session(send))).toEqual({ ok: true, data: answer });
    expect(request(send)).toEqual(['POST', `${API}/people/${ID}/invite/resend`, undefined]);
    await resendInvite('../me', session(send));
    expect((send.mock.calls[1] as unknown as [string])[0]).toBe(
      `${API}/people/..%2Fme/invite/resend`,
    );
  });

  it('says a resend that came too soon is too soon, not an error', async () => {
    const send = failing(429, 'too_many_requests');
    expect(await resendInvite(ID, session(send))).toEqual({ ok: false, kind: 'too_soon' });
  });

  it('keeps every other refusal of a resend as the reason the screens know', async () => {
    expect(await resendInvite(ID, session(failing(409, 'conflict')))).toEqual({
      ok: false,
      kind: 'conflict',
    });
    expect(await resendInvite(ID, session(failing(404, 'not_found')))).toEqual({
      ok: false,
      kind: 'not_found',
    });
  });

  it('waits longer for the two calls that send mail before they answer', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const person = aPerson({ status: 'deactivated', hasSignedIn: false, deactivatedAt: AT });
    await sendInvites({ emails: ['ana@example.com'] }, session(answering(200, { results: [] })));
    await resendInvite(ID, session(failing(409, 'conflict')));
    await cancelInvite(ID, session(answering(200, person)));
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([30_000, 30_000, 8000]);
    timeout.mockRestore();
  });

  it('cancels an invite and gives the person back as they are now', async () => {
    const person = aPerson({ status: 'deactivated', hasSignedIn: false, deactivatedAt: AT });
    const send = answering(200, person);
    expect(await cancelInvite(ID, session(send))).toEqual({ ok: true, data: person });
    expect(request(send)).toEqual(['POST', `${API}/people/${ID}/invite/cancel`, undefined]);
  });

  it('asks whether mail is set up', async () => {
    const send = answering(200, { configured: false });
    expect(await fetchMailStatus(session(send))).toEqual({ ok: true, data: { configured: false } });
    expect(request(send)).toEqual(['GET', `${API}/mail/status`, undefined]);
  });
});
