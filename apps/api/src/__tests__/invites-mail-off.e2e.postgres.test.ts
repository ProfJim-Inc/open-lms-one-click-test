import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InviteOpenResponse, MailStatusResponse } from '@open-lms/contracts';
import {
  anAddress,
  api,
  invite,
  inviteRowsOf,
  open,
  openE2eWorld,
  POSTGRES_URL,
  tokenIn,
  userOf,
  WEB,
  type E2eWorld,
} from './invites-e2e-world.js';
import { hashOf } from '../invites/link.js';

// An install with no mail settings: every invite still works, and its link is handed to the admin.
describe.skipIf(!POSTGRES_URL)('inviting people with mail off, on real Postgres', () => {
  let w: E2eWorld;
  const emails = [anAddress('ada'), anAddress('grace'), anAddress('edsger')];
  const tokens: string[] = [];
  const people: string[] = [];

  beforeAll(async () => {
    w = await openE2eWorld('invites_mail_off', 'off');
  });

  afterAll(async () => {
    await w.close();
  });

  it('says mail is off', async () => {
    const res = await api(w).get('/mail/status');

    expect(res.status).toBe(200);
    expect(MailStatusResponse.parse(res.body)).toEqual({ configured: false });
  });

  it('invites the addresses of a list and answers invalid for the one that is not an address', async () => {
    const [ada, grace, edsger] = emails;

    const results = await invite(w, [ada, 'not an address', grace, edsger], { role: 'author' });

    expect(results.map(({ email, outcome }) => ({ email, outcome }))).toEqual([
      { email: ada, outcome: 'invited' },
      { email: 'not an address', outcome: 'invalid' },
      { email: grace, outcome: 'invited' },
      { email: edsger, outcome: 'invited' },
    ]);
    for (const result of results.filter((one) => one.outcome === 'invited')) {
      people.push(result.personId ?? '');
      tokens.push(tokenIn(result.link));
    }
    expect(people.every((id) => id !== '')).toBe(true);
  });

  it('gave each invited address a link, said no mail was tried, and kept only the hash', async () => {
    const results = await invite(w, [anAddress(), anAddress()]);

    for (const result of results) {
      expect(result).toMatchObject({ outcome: 'invited', mail: 'not_configured' });
      expect(result.link).toMatch(new RegExp(`^${WEB}/invite/[\\w-]{43}$`));
      const [row] = await inviteRowsOf(w, result.personId ?? '');
      expect(row).toMatchObject({
        tokenHash: hashOf(tokenIn(result.link)),
        lastMailOutcome: 'not_configured',
        sendCount: 1,
      });
      expect(await userOf(w, result.personId ?? '')).toMatchObject({ status: 'invited' });
    }
  });

  it.each([0, 1, 2])('opens the link of invited person %i for exactly that person', async (n) => {
    const res = await open(w, tokens[n]);

    expect(res.status).toBe(200);
    expect(InviteOpenResponse.parse(res.body)).toEqual({
      organisationName: w.orgName,
      email: emails[n],
      landing: '/admin',
      account: 'none',
    });
  });

  it('logged the list by its counts and each opening by ids, and never a link', () => {
    const lines = w.logged.lines();
    expect(lines).toContainEqual(
      expect.objectContaining({
        msg: 'invite created',
        invited: 3,
        invalid: 1,
        alreadyMember: 0,
        mailed: 0,
        role: 'author',
      }),
    );
    for (const personId of people) {
      expect(lines).toContainEqual(expect.objectContaining({ msg: 'invite opened', personId }));
    }
    expect(lines.map((line) => line.msg)).not.toContain('invite sent');
    const written = JSON.stringify(lines);
    for (const secret of [...emails, ...tokens, `${WEB}/invite`]) {
      expect(written).not.toContain(secret);
    }
  });
});
