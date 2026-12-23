import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InvitesResponse } from '@open-lms/contracts';
import { seedPerson } from '@open-lms/db/testing';
import {
  anAddress,
  as,
  inviteRows,
  openInviteWorld,
  WEB,
  type InviteWorld,
} from '../../__tests__/invites.js';
import { type Mailer, type MailResult } from '../../mail/mailer.js';

let w: InviteWorld;

beforeAll(async () => {
  w = await openInviteWorld();
});

beforeEach(() => {
  w.logged.length = 0;
});

afterAll(async () => {
  await w.close();
});

interface Counting extends Mailer {
  asked: string[];
}

const mailerThat = (answer: (to: string) => Promise<MailResult>): Counting => {
  const asked: string[] = [];
  return {
    configured: true,
    asked,
    send: ({ to }) => {
      asked.push(to);
      return answer(to);
    },
  };
};

const never = (): Promise<MailResult> => new Promise(() => undefined);
const addresses = (count: number): string[] => Array.from({ length: count }, () => anAddress());
const QUICK = { sendTimeoutMs: 80, batchTimeoutMs: 200 };
const LINK = new RegExp(`^${WEB}/invite/[\\w-]{43}$`);

describe('POST /invites when the mail server does not answer', () => {
  it('answers in bounded time, with every address invited and its link', async () => {
    const mailer = mailerThat(never);
    const emails = addresses(12);
    const started = Date.now();

    const res = await as(w, w.admin, { mailer, ...QUICK })
      .post('/invites')
      .send({ emails });

    expect(Date.now() - started).toBeLessThan(3000);
    expect(res.status).toBe(200);
    const { results } = InvitesResponse.parse(res.body);
    expect(results.map((result) => result.email)).toEqual(emails);
    for (const result of results) {
      expect(result).toMatchObject({ outcome: 'invited', mail: 'failed' });
      expect(result.link).toMatch(LINK);
      expect(await inviteRows(w, result.personId ?? '')).toHaveLength(1);
    }
  });

  it('stops asking once the time for the list is up', async () => {
    const mailer = mailerThat(never);

    await as(w, w.admin, { mailer, ...QUICK })
      .post('/invites')
      .send({ emails: addresses(40) });

    // Five at a time, each given at most 80 ms, for 200 ms: three rounds at the very most.
    expect(mailer.asked.length).toBeLessThanOrEqual(15);
    expect(w.logged.map((line) => line.msg)).toContain('invite mails cut short');
  });

  it('shows such an invite as failed on the person, so a resend is offered', async () => {
    const [email] = addresses(1);

    const res = await as(w, w.admin, { mailer: mailerThat(never), ...QUICK })
      .post('/invites')
      .send({ emails: [email] });

    const one = await as(w).get(`/people/${res.body.results[0].personId}`);
    expect(one.body.invite).toMatchObject({ mail: 'failed', sendCount: 1 });
  });

  it('writes down how a late mail really went, after the answer has gone', async () => {
    const mailer = mailerThat(async () => {
      await sleep(250);
      return { outcome: 'sent' };
    });

    const res = await as(w, w.admin, { mailer, ...QUICK })
      .post('/invites')
      .send({ emails: addresses(1) });

    const { personId } = res.body.results[0];
    expect(res.body.results[0].mail).toBe('failed');
    expect((await inviteRows(w, personId))[0].lastMailOutcome).toBeNull();
    await sleep(400);
    expect((await inviteRows(w, personId))[0].lastMailOutcome).toBe('sent');
  });
});

describe('POST /invites when the mail server cannot be reached', () => {
  it('stops after the first mails fail to connect, and answers every link', async () => {
    const mailer = mailerThat(() => Promise.resolve({ outcome: 'failed', reason: 'ECONNECTION' }));
    const emails = addresses(20);

    const res = await as(w, w.admin, { mailer }).post('/invites').send({ emails });

    expect(mailer.asked.length).toBeLessThanOrEqual(5);
    const { results } = InvitesResponse.parse(res.body);
    expect(results).toHaveLength(20);
    for (const result of results) {
      expect(result).toMatchObject({ outcome: 'invited', mail: 'failed' });
      expect(result.link).toMatch(LINK);
      expect(await inviteRows(w, result.personId ?? '')).toMatchObject([
        { lastMailOutcome: 'failed' },
      ]);
    }
  });

  it('goes on to the next address when the server refuses only one', async () => {
    const emails = addresses(8);
    const mailer = mailerThat((to) =>
      Promise.resolve(
        to === emails[0] ? { outcome: 'failed', reason: 'EENVELOPE 550' } : { outcome: 'sent' },
      ),
    );

    const res = await as(w, w.admin, { mailer }).post('/invites').send({ emails });

    expect(mailer.asked).toHaveLength(8);
    expect(res.body.results.map((result: { mail: string }) => result.mail)).toEqual([
      'failed',
      ...Array.from({ length: 7 }, () => 'sent'),
    ]);
  });

  it('answers a failed mail, not an error, when the mailer breaks its promise never to throw', async () => {
    const mailer = mailerThat(() => Promise.reject(new Error('unexpected')));

    const res = await as(w, w.admin, { mailer })
      .post('/invites')
      .send({ emails: addresses(1) });

    expect(res.status).toBe(200);
    expect(res.body.results[0]).toMatchObject({
      mail: 'failed',
      link: expect.stringMatching(LINK),
    });
  });
});

describe('POST /people/:id/invite/resend when the mail server does not answer', () => {
  it('answers within the time one mail may take, with the link', async () => {
    const byHand = await seedPerson(w.t.db, w.org);
    const started = Date.now();

    const res = await as(w, w.admin, { mailer: mailerThat(never), ...QUICK }).post(
      `/people/${byHand}/invite/resend`,
    );

    expect(Date.now() - started).toBeLessThan(2000);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ mail: 'failed', link: expect.stringMatching(LINK) });
    expect(w.logged).toContainEqual(
      expect.objectContaining({ msg: 'invite mail failed', reason: 'DEADLINE', personId: byHand }),
    );
  });
});
