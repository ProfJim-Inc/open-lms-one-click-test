import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ErrorBody, INVITE_LIMITS, InviteResendResponse, Person } from '@open-lms/contracts';
import { seedPerson } from '@open-lms/db/testing';
import {
  aMinuteLater,
  as,
  changeInvite,
  changeUser,
  GONE,
  invited,
  inviteRows,
  mailTo,
  MINUTE_MS,
  openInviteWorld,
  tokenIn,
  WEB,
  type InviteWorld,
} from '../../__tests__/invites.js';
import { auditAbout, personRow, seedSignedIn } from '../../__tests__/people.js';
import { loadPrincipal } from '../../auth/principal.js';
import { hashOf } from '../../invites/link.js';
import { noMailer } from '../../mail/mailer.js';

let w: InviteWorld;

beforeAll(async () => {
  w = await openInviteWorld();
});

beforeEach(() => {
  w.mail.result = () => ({ outcome: 'sent' });
  w.logged.length = 0;
});

afterAll(async () => {
  await w.close();
});

const errorOf = (body: unknown) => ErrorBody.parse(body).error;
const resend = (id: string, by = w.admin) => as(w, by).post(`/people/${id}/invite/resend`);
const cancel = (id: string, by = w.admin) => as(w, by).post(`/people/${id}/invite/cancel`);
const open = (token: string) => as(w).get(`/invites/open/${token}`);
const gone = { status: 'deactivated' as const, deactivatedAt: new Date('2026-01-02T03:04:05Z') };

describe('POST /people/:id/invite/resend', () => {
  it('mails a new link, counts it, and the link before it stops working', async () => {
    const first = await invited(w);
    await aMinuteLater(w, first.personId);

    const res = await resend(first.personId);

    expect(res.status).toBe(200);
    const answer = InviteResendResponse.parse(res.body);
    expect(answer).toEqual(res.body);
    expect(answer.mail).toBe('sent');
    expect(answer).not.toHaveProperty('link');
    expect(Date.parse(answer.nextResendAt) - Date.parse(answer.sentAt)).toBe(
      INVITE_LIMITS.resendSeconds * 1000,
    );
    const token = tokenIn(mailTo(w, first.email));
    expect(token).not.toBe(first.token);
    expect(await inviteRows(w, first.personId)).toMatchObject([
      { tokenHash: hashOf(token), sendCount: 2, lastMailOutcome: 'sent' },
    ]);
    expect((await open(first.token)).status).toBe(404);
    expect((await open(token)).status).toBe(200);
  });

  it('shows the new link’s times on the person', async () => {
    const first = await invited(w);
    await aMinuteLater(w, first.personId);

    const res = await resend(first.personId);

    const one = await as(w).get(`/people/${first.personId}`);
    expect(Person.parse(one.body).invite).toMatchObject({
      sentAt: res.body.sentAt,
      sendCount: 2,
      mail: 'sent',
    });
  });

  it('records who sent it again, and nothing of the link', async () => {
    const first = await invited(w);
    await aMinuteLater(w, first.personId);

    const res = await resend(first.personId, w.itAdmin);

    const records = await auditAbout(w.t, first.personId);
    expect(records.at(-1)).toEqual({
      action: 'person.updated',
      actorType: 'person',
      actorId: w.itAdmin.id,
      details: { changed: ['invite'] },
      requestId: res.headers['x-request-id'],
    });
  });

  it('sends again at once after a mail that did not go out, and then keeps the minute', async () => {
    const first = await invited(w);
    await aMinuteLater(w, first.personId);
    w.mail.result = () => ({ outcome: 'failed', reason: 'EENVELOPE 550' });
    const failed = await resend(first.personId);
    w.mail.result = () => ({ outcome: 'sent' });

    const again = await resend(first.personId);
    const tooSoon = await resend(first.personId);

    expect([failed.status, again.status, tooSoon.status]).toEqual([200, 200, 429]);
    expect(failed.body).toMatchObject({ mail: 'failed', nextResendAt: failed.body.sentAt });
    expect(again.body.mail).toBe('sent');
    expect(Date.parse(again.body.nextResendAt) - Date.parse(again.body.sentAt)).toBe(MINUTE_MS);
    expect(await inviteRows(w, first.personId)).toMatchObject([
      { tokenHash: hashOf(tokenIn(mailTo(w, first.email))), sendCount: 3, lastMailOutcome: 'sent' },
    ]);
    expect(w.logged.filter((line) => line.msg === 'invite resent')).toMatchObject([
      { sendCount: 2, mail: 'failed' },
      { sendCount: 3, mail: 'sent' },
    ]);
  });

  it('answers 429 within the minute, and says when the next one may go', async () => {
    const first = await invited(w);
    const [row] = await inviteRows(w, first.personId);
    const mails = w.mailer.sent.length;

    const res = await resend(first.personId);

    expect(res.status).toBe(429);
    expect(errorOf(res.body)).toMatchObject({
      code: 'too_many_requests',
      details: [
        {
          path: 'nextResendAt',
          message: new Date(row.lastSentAt.getTime() + MINUTE_MS).toISOString(),
        },
      ],
    });
    expect(w.mailer.sent).toHaveLength(mails);
    expect((await open(first.token)).status).toBe(200);
  });

  it('works on an invite that ran out, and gives it seven more days', async () => {
    const first = await invited(w);
    await changeInvite(w, first.personId, {
      lastSentAt: new Date(Date.now() - 8 * 24 * 60 * MINUTE_MS),
      expiresAt: new Date(Date.now() - 24 * 60 * MINUTE_MS),
    });

    const res = await resend(first.personId);

    expect(res.status).toBe(200);
    const [row] = await inviteRows(w, first.personId);
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 60 * MINUTE_MS);
  });

  it('gives someone added by hand their first invite', async () => {
    const byHand = await seedPerson(w.t.db, w.org);

    const res = await resend(byHand);

    expect(res.status).toBe(200);
    expect(await inviteRows(w, byHand)).toMatchObject([{ sendCount: 1, invitedBy: w.admin.id }]);
    const one = await as(w).get(`/people/${byHand}`);
    expect(one.body.invite).toMatchObject({ sendCount: 1, mail: 'sent' });
  });

  it('answers the link when the mail did not go out', async () => {
    const byHand = await seedPerson(w.t.db, w.org);

    const res = await as(w, w.admin, { mailer: noMailer }).post(`/people/${byHand}/invite/resend`);

    expect(res.body).toMatchObject({ mail: 'not_configured' });
    expect(res.body.link).toMatch(new RegExp(`^${WEB}/invite/[\\w-]{43}$`));
    expect((await open(res.body.link.split('/').pop())).status).toBe(200);
  });

  it('gives a new link at once while mail is off: nothing was mailed, so nobody waits', async () => {
    const byHand = await seedPerson(w.t.db, w.org);
    const withMailOff = () =>
      as(w, w.admin, { mailer: noMailer }).post(`/people/${byHand}/invite/resend`);

    const first = await withMailOff();
    const again = await withMailOff();

    expect([first.status, again.status]).toEqual([200, 200]);
    expect(first.body).toMatchObject({ mail: 'not_configured', nextResendAt: first.body.sentAt });
    expect(again.body.link).not.toBe(first.body.link);
    expect(await inviteRows(w, byHand)).toMatchObject([
      { sendCount: 2, lastMailOutcome: 'not_configured' },
    ]);
  });

  it.each([
    ['has signed in', () => seedSignedIn(w.t, w.org)],
    ['is deactivated', () => seedPerson(w.t.db, w.org, gone)],
  ])('answers 409 for someone who %s', async (_what, seed) => {
    const id = await seed();

    const res = await resend(id);

    expect(res.status).toBe(409);
    expect(errorOf(res.body).code).toBe('conflict');
    expect(await inviteRows(w, id)).toEqual([]);
  });

  it('answers 404 for a person who is not there, or is in another organisation', async () => {
    const res = await resend(crypto.randomUUID());

    expect(res.status).toBe(404);
    expect(errorOf(res.body).code).toBe('not_found');
  });

  it('answers 403 for a person who may do more than the caller', async () => {
    const above = await invited(w, w.itAdmin, { role: 'it_admin' });
    await aMinuteLater(w, above.personId);

    const res = await resend(above.personId);

    expect(res.status).toBe(403);
    expect((await open(above.token)).status).toBe(200);
  });

  it('answers 403 to someone who may not manage people, and 400 for an id that is not one', async () => {
    const first = await invited(w);

    expect((await resend(first.personId, w.manager)).status).toBe(403);
    expect((await resend('ada')).status).toBe(400);
  });

  it('logs the resend with ids and the count', async () => {
    const first = await invited(w);
    await aMinuteLater(w, first.personId);
    w.logged.length = 0;

    await resend(first.personId);

    const [row] = await inviteRows(w, first.personId);
    expect(w.logged).toEqual([
      expect.objectContaining({ msg: 'invite sent', personId: first.personId, inviteId: row.id }),
      expect.objectContaining({
        level: 'info',
        msg: 'invite resent',
        personId: first.personId,
        inviteId: row.id,
        sendCount: 2,
        mail: 'sent',
      }),
    ]);
    expect(JSON.stringify(w.logged)).not.toContain(first.email);
  });
});

describe('POST /people/:id/invite/cancel', () => {
  it('deactivates the person, ends the invite and the link', async () => {
    const first = await invited(w);

    const res = await cancel(first.personId);

    expect(res.status).toBe(200);
    expect(Person.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({ id: first.personId, status: 'deactivated', invite: null });
    const [row] = await inviteRows(w, first.personId);
    expect(row.cancelledAt).toBeInstanceOf(Date);
    expect((await personRow(w.t, first.personId))?.status).toBe('deactivated');
    const opened = await open(first.token);
    expect(opened.status).toBe(404);
    expect(errorOf(opened.body).message).toBe(GONE);
  });

  it('records the deactivation under who cancelled, and logs it', async () => {
    const first = await invited(w);
    w.logged.length = 0;

    const res = await cancel(first.personId, w.itAdmin);

    expect((await auditAbout(w.t, first.personId)).at(-1)).toEqual({
      action: 'person.deactivated',
      actorType: 'person',
      actorId: w.itAdmin.id,
      details: {},
      requestId: res.headers['x-request-id'],
    });
    expect(w.logged).toEqual([
      expect.objectContaining({ level: 'info', msg: 'invite cancelled', personId: first.personId }),
    ]);
  });

  it.each([
    ['was added by hand and holds no invite', () => seedPerson(w.t.db, w.org), 'invited'],
    ['has signed in', () => seedSignedIn(w.t, w.org), 'active'],
  ])('answers 409 for someone who %s, and leaves them as they are', async (_what, seed, status) => {
    const id = await seed();

    const res = await cancel(id);

    expect(res.status).toBe(409);
    expect(errorOf(res.body).code).toBe('conflict');
    expect((await personRow(w.t, id))?.status).toBe(status);
  });

  it('answers 409 the second time', async () => {
    const first = await invited(w);
    await cancel(first.personId);

    expect((await cancel(first.personId)).status).toBe(409);
  });

  it('answers 404 for nobody, 403 above the caller, 403 without the permission, 400 for a bad id', async () => {
    const above = await invited(w, w.itAdmin, { role: 'it_admin' });
    const first = await invited(w);

    expect((await cancel(crypto.randomUUID())).status).toBe(404);
    expect((await cancel(above.personId)).status).toBe(403);
    expect((await cancel(first.personId, w.manager)).status).toBe(403);
    expect((await cancel('ada')).status).toBe(400);
    expect((await open(above.token)).status).toBe(200);
  });

  it('lets the person be reactivated and invited again with a first link', async () => {
    const first = await invited(w);
    await cancel(first.personId);
    const back = await as(w).post(`/people/${first.personId}/reactivate`);
    expect(back.body).toMatchObject({ status: 'invited', invite: null });

    const res = await resend(first.personId);

    expect(res.status).toBe(200);
    const token = tokenIn(mailTo(w, first.email));
    expect((await open(token)).status).toBe(200);
    expect((await open(first.token)).status).toBe(404);
    const one = await as(w).get(`/people/${first.personId}`);
    expect(one.body.invite).toMatchObject({ sendCount: 1 });
  });
});

describe('an invite and the other things done to a person', () => {
  it('ends when the person is deactivated by hand, and stays ended when they come back', async () => {
    const first = await invited(w);

    const off = await as(w).post(`/people/${first.personId}/deactivate`);
    const on = await as(w).post(`/people/${first.personId}/reactivate`);

    expect(off.body.invite).toBeNull();
    expect(on.body).toMatchObject({ status: 'invited', invite: null });
    expect((await open(first.token)).status).toBe(404);
  });

  it('stops opening when the address is changed, and can be sent to the new one at once', async () => {
    const first = await invited(w);
    const email = `moved-${first.email}`;

    const changed = await as(w).patch(`/people/${first.personId}`).send({ email });

    expect(Date.parse(changed.body.invite.expiresAt)).toBeLessThanOrEqual(Date.now());
    expect((await open(first.token)).status).toBe(404);
    expect((await resend(first.personId)).status).toBe(200);
    const opened = await open(tokenIn(mailTo(w, email)));
    expect(opened.body).toMatchObject({ email });
  });

  it('stays on the person’s answer when a role is given to them', async () => {
    const first = await invited(w);

    const res = await as(w).put(`/people/${first.personId}/roles/author`);

    expect(res.body.invite).toMatchObject({ sendCount: 1, mail: 'sent' });
  });

  it('is marked accepted at the first sign-in, with a line that names it by id', async () => {
    const first = await invited(w);
    const claims = { subject: `subject-${crypto.randomUUID()}`, email: first.email };
    w.logged.length = 0;

    const principal = await loadPrincipal(w.t.db, { ...claims, emailVerified: true }, (entry) =>
      w.logged.push(entry),
    );
    await loadPrincipal(w.t.db, { ...claims, emailVerified: true }, (entry) =>
      w.logged.push(entry),
    );

    const [row] = await inviteRows(w, first.personId);
    expect(principal.id).toBe(first.personId);
    expect(row.acceptedAt).toBeInstanceOf(Date);
    expect(w.logged).toEqual([
      { level: 'info', msg: 'invite accepted', inviteId: row.id, personId: first.personId },
    ]);
    const one = await as(w).get(`/people/${first.personId}`);
    expect(one.body).toMatchObject({ status: 'active', hasSignedIn: true, invite: null });
    expect((await open(first.token)).status).toBe(404);
    expect((await resend(first.personId)).status).toBe(409);
    expect((await cancel(first.personId)).status).toBe(409);
  });

  it('is gone from the person once they have signed in', async () => {
    const first = await invited(w);
    await changeUser(w, first.personId, { status: 'active', externalId: crypto.randomUUID() });

    const one = await as(w).get(`/people/${first.personId}`);

    expect(one.body).toMatchObject({ status: 'active', invite: null });
    expect((await open(first.token)).status).toBe(404);
  });
});
