import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, Person } from '@open-lms/contracts';
import { seedPerson, type OpenTestDb } from '@open-lms/db/testing';
import {
  aMinuteLater,
  anAddress,
  api,
  cancel,
  invite,
  inviteOne,
  inviteRowsOf,
  linesSince,
  mailedToken,
  mailsTo,
  open,
  openE2eWorld,
  POSTGRES_URL,
  refusalOf,
  resend,
  rolesOf,
  signInAs,
  tokenIn,
  userOf,
  type E2eWorld,
} from './invites-e2e-world.js';
import { giveRoleRow, seedSignedIn } from './people.js';

const DOMAIN = [
  'invite created',
  'invite resent',
  'invite cancelled',
  'invite opened',
  'invite accepted',
];
const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;

// What happens around an invite after it is made, each on the whole API and a real Postgres.
describe.skipIf(!POSTGRES_URL)('the edges of an invite, on real Postgres', () => {
  let w: E2eWorld;
  let t: OpenTestDb;

  beforeAll(async () => {
    w = await openE2eWorld('invites_edges', 'off');
    t = { db: w.db } as OpenTestDb;
  });

  afterAll(async () => {
    await w.close();
  });

  describe('inviting and resending inside the minute', () => {
    let mailed: E2eWorld;

    beforeAll(async () => {
      mailed = await openE2eWorld('invites_edges_mailed', 'smtp');
    });

    afterAll(async () => {
      await mailed.close();
    });

    it('leaves a waiting person whose invite was mailed a moment ago as they are', async () => {
      const first = await inviteOne(mailed);

      const [again] = await invite(mailed, [first.email]);

      expect(first.mail).toBe('sent');
      expect(again).toEqual({
        email: first.email,
        outcome: 'already_member',
        personId: first.personId,
      });
      expect(await inviteRowsOf(mailed, first.personId)).toMatchObject([{ sendCount: 1 }]);
      expect(mailsTo(mailed, first.email)).toHaveLength(1);
      expect((await open(mailed, first.token)).status).toBe(200);
    });

    it('refuses a second resend straight after one that was mailed', async () => {
      const first = await inviteOne(mailed, { role: 'manager' });
      expect((await resend(mailed, first.personId)).status).toBe(429);
      await aMinuteLater(mailed, first.personId);
      const from = mailed.logged.lines().length;

      const sent = await resend(mailed, first.personId);
      const atOnce = await resend(mailed, first.personId);

      expect(sent.status).toBe(200);
      expect(sent.body.mail).toBe('sent');
      expect((await open(mailed, first.token)).status).toBe(404);
      expect((await open(mailed, mailedToken(mailed, first.email))).status).toBe(200);
      expect(atOnce.status).toBe(429);
      expect(codeOf(atOnce.body)).toBe('too_many_requests');
      expect(ErrorBody.parse(atOnce.body).error.details).toEqual([
        { path: 'nextResendAt', message: sent.body.nextResendAt },
      ]);
      expect(mailsTo(mailed, first.email)).toHaveLength(2);
      const [row] = await inviteRowsOf(mailed, first.personId);
      expect(row.sendCount).toBe(2);
      expect(await rolesOf(mailed, first.personId)).toEqual(['manager']);
      expect(linesSince(mailed, from, DOMAIN)).toMatchObject([
        { msg: 'invite resent', personId: first.personId, inviteId: row.id, sendCount: 2 },
        { msg: 'invite opened', personId: first.personId, inviteId: row.id },
      ]);
    });

    it('gives a waiting person a new link at once when the first was only shown', async () => {
      const first = await inviteOne(w);

      const [again] = await invite(w, [first.email]);

      expect(again).toMatchObject({
        outcome: 'invited',
        mail: 'not_configured',
        personId: first.personId,
      });
      expect(await inviteRowsOf(w, first.personId)).toMatchObject([{ sendCount: 2 }]);
      expect((await open(w, first.token)).status).toBe(404);
      expect((await open(w, tokenIn(again.link))).status).toBe(200);
    });

    it('lets one resend follow another at once while no mail is tried', async () => {
      const first = await inviteOne(w);

      const sent = await resend(w, first.personId);
      const atOnce = await resend(w, first.personId);

      expect([sent.status, atOnce.status]).toEqual([200, 200]);
      expect(atOnce.body).toMatchObject({ mail: 'not_configured' });
      expect(atOnce.body.nextResendAt).toBe(atOnce.body.sentAt);
      expect(await inviteRowsOf(w, first.personId)).toMatchObject([{ sendCount: 3 }]);
      expect((await open(w, tokenIn(sent.body.link))).status).toBe(404);
      expect((await open(w, tokenIn(atOnce.body.link))).status).toBe(200);
    });

    it('logged no address, link or token of the mailed invites either', () => {
      const written = JSON.stringify(mailed.logged.lines());

      expect(written).not.toContain('@example.com');
      expect(written).not.toContain('lms.test/invite');
    });
  });

  describe('cancelling', () => {
    it('answers a cancelled link exactly as it answers one that never was', async () => {
      const first = await inviteOne(w);
      const from = w.logged.lines().length;

      const cancelled = await cancel(w, first.personId);
      const gone = await open(w, first.token);
      const unknown = await open(w, first.token.split('').reverse().join(''));

      expect(cancelled.status).toBe(200);
      expect(Person.parse(cancelled.body)).toMatchObject({ status: 'deactivated', invite: null });
      expect(gone.status).toBe(404);
      expect(unknown.status).toBe(404);
      expect(refusalOf(gone.body)).toEqual(refusalOf(unknown.body));
      expect(gone.headers['cache-control']).toBe(unknown.headers['cache-control']);
      expect(linesSince(w, from, DOMAIN)).toMatchObject([
        { msg: 'invite cancelled', personId: first.personId },
      ]);
    });

    it.each([
      ['a resend', (id: string) => resend(w, id), 409],
      ['a second cancel', (id: string) => cancel(w, id), 409],
    ])('refuses %s after the cancel', async (_what, act, status) => {
      const first = await inviteOne(w);
      await cancel(w, first.personId);

      const res = await act(first.personId);

      expect(res.status).toBe(status);
      expect(codeOf(res.body)).toBe('conflict');
      expect(await inviteRowsOf(w, first.personId)).toHaveLength(1);
    });

    it('answers already a member when the cancelled person is invited again', async () => {
      const first = await inviteOne(w);
      await cancel(w, first.personId);

      const [again] = await invite(w, [first.email]);

      expect(again).toMatchObject({ outcome: 'already_member', personId: first.personId });
      expect((await userOf(w, first.personId)).status).toBe('deactivated');
    });

    it('lets the person be reactivated, then makes a first invite on resend', async () => {
      const first = await inviteOne(w);
      await cancel(w, first.personId);

      const back = await api(w).post(`/people/${first.personId}/reactivate`);
      const sent = await resend(w, first.personId);

      expect(Person.parse(back.body)).toMatchObject({ status: 'invited', invite: null });
      expect(sent.status).toBe(200);
      const live = (await inviteRowsOf(w, first.personId)).filter((row) => !row.cancelledAt);
      expect(live).toMatchObject([{ sendCount: 1 }]);
      expect((await open(w, tokenIn(sent.body.link))).status).toBe(200);
      expect((await open(w, first.token)).status).toBe(404);
      const one = await api(w).get(`/people/${first.personId}`);
      expect(one.body.invite).toMatchObject({ sendCount: 1, mail: 'not_configured' });
    });
  });

  describe('people who are already here', () => {
    it('leaves an active person and their roles as they are', async () => {
      const email = anAddress('member');
      const member = await seedSignedIn(t, w.org, { email });
      await giveRoleRow(t, w.org, member, 'manager');

      const [result] = await invite(w, [email], { role: 'author' });

      expect(result).toEqual({ email, outcome: 'already_member', personId: member });
      expect(await rolesOf(w, member)).toEqual(['manager']);
      expect(await inviteRowsOf(w, member)).toEqual([]);
      expect(await userOf(w, member)).toMatchObject({ status: 'active' });
    });
  });

  describe('changing the address of an invited person', () => {
    it('stops the link sent to the old address, and a resend may follow at once', async () => {
      const first = await inviteOne(w);
      const email = anAddress('moved');

      const changed = await api(w).patch(`/people/${first.personId}`).send({ email });

      expect(changed.status).toBe(200);
      expect(Date.parse(changed.body.invite.expiresAt)).toBeLessThanOrEqual(Date.now());
      expect((await open(w, first.token)).status).toBe(404);
      const sent = await resend(w, first.personId);
      expect(sent.status).toBe(200);
      expect((await open(w, tokenIn(sent.body.link))).body).toMatchObject({ email });
    });
  });

  describe('deactivating an invited person', () => {
    it('ends the link, and nothing is sent to them again', async () => {
      const first = await inviteOne(w);

      const off = await api(w).post(`/people/${first.personId}/deactivate`);

      expect(off.status).toBe(200);
      expect(off.body).toMatchObject({ status: 'deactivated', invite: null });
      expect((await open(w, first.token)).status).toBe(404);
      const again = await resend(w, first.personId);
      expect(again.status).toBe(409);
      expect(codeOf(again.body)).toBe('conflict');
      expect((await inviteRowsOf(w, first.personId))[0].cancelledAt).toBeInstanceOf(Date);
    });
  });

  describe('the first sign-in of an invited person', () => {
    it('lands them where the link said, active, with the role, and uses the invite up', async () => {
      const first = await inviteOne(w, { role: 'author' });
      const landing = (await open(w, first.token)).body.landing;
      const from = w.logged.lines().length;

      const principal = await signInAs(w, first.email);

      expect(landing).toBe('/admin');
      expect(principal).toMatchObject({ id: first.personId, roles: ['author'] });
      expect(principal.permissions).toContain('courses.manage');
      const one = await api(w).get(`/people/${first.personId}`);
      expect(Person.parse(one.body)).toMatchObject({
        status: 'active',
        hasSignedIn: true,
        invite: null,
      });
      expect(one.body.roles).toMatchObject([{ role: 'author' }]);
      const [row] = await inviteRowsOf(w, first.personId);
      expect(row.acceptedAt).toBeInstanceOf(Date);
      expect((await open(w, first.token)).status).toBe(404);
      expect((await resend(w, first.personId)).status).toBe(409);
      expect((await cancel(w, first.personId)).status).toBe(409);
      expect(linesSince(w, from, DOMAIN)).toMatchObject([
        { msg: 'invite accepted', inviteId: row.id, personId: first.personId },
      ]);
    });

    it('shows the invited person by their email until sign-in brings their name', async () => {
      const first = await inviteOne(w);
      const waiting = await api(w).get(`/people/${first.personId}`);

      const principal = await signInAs(w, first.email, 'Ada Okafor');

      expect(Person.parse(waiting.body)).toMatchObject({ email: first.email, displayName: null });
      expect(principal).toMatchObject({ id: first.personId, displayName: 'Ada Okafor' });
      const signedIn = await api(w).get(`/people/${first.personId}`);
      expect(Person.parse(signedIn.body)).toMatchObject({
        displayName: 'Ada Okafor',
        status: 'active',
      });
    });

    it('lands someone invited without a role on the learner home', async () => {
      const first = await inviteOne(w);

      expect((await open(w, first.token)).body.landing).toBe('/');
      expect((await signInAs(w, first.email)).permissions).toEqual([]);
    });

    it('does not let a person added by hand in on a link that was never made', async () => {
      const byHand = await seedPerson(w.db, w.org);

      expect(await inviteRowsOf(w, byHand)).toEqual([]);
      expect((await cancel(w, byHand)).status).toBe(409);
    });
  });

  it('never logged an address, a link or a token', () => {
    const written = JSON.stringify(w.logged.lines());

    expect(written).not.toContain('@example.com');
    expect(written).not.toContain('lms.test/invite');
  });
});
