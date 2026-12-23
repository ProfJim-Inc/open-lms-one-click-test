import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InvitesResponse } from '@open-lms/contracts';
import { seedPerson } from '@open-lms/db/testing';
import { anAddress, as, openInviteWorld, type InviteWorld } from '../../__tests__/invites.js';
import { type SignInAccounts } from '../../invites/accounts.js';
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

const SENT: MailResult = { outcome: 'sent' };
const addresses = (count: number): string[] => Array.from({ length: count }, () => anAddress());

/** A mail server that takes `ms` for each mail, and keeps who it was asked to mail. */
function mailerTaking(ms: number): Mailer & { asked: string[] } {
  const asked: string[] = [];
  return {
    configured: true,
    asked,
    send: async ({ to }) => {
      asked.push(to);
      await sleep(ms);
      return SENT;
    },
  };
}

/** A sign-in server whose every account takes as long as `answer` does. */
function accountsThat(answer: () => Promise<void>): SignInAccounts & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    ensureFor: ({ personId }) => {
      asked.push(personId);
      return answer();
    },
  };
}

const never = (): Promise<void> => new Promise(() => undefined);
const messages = () => w.logged.map((line) => line.msg);
const mailsOf = (body: unknown) => InvitesResponse.parse(body).results.map((result) => result.mail);
const allSent = (count: number) => Array.from({ length: count }, () => 'sent');

// The account and the mail each have their own time. A slow sign-in server is not a slow mail
// server: it must not use up a mail's time, stop the mails after it, or be told as a mail failure.
describe('POST /invites when the sign-in server is slow', () => {
  // Each step stays under its own limit, and the two together are over the mail's.
  const EACH = { accountTimeoutMs: 1000, sendTimeoutMs: 1000 };
  const ROOMY = { accountBatchTimeoutMs: 8000, batchTimeoutMs: 8000 };

  it('still gives every mail of a batch its full time, and sends them all', async () => {
    const mailer = mailerTaking(500);
    const accounts = accountsThat(() => sleep(600));
    const emails = addresses(7);

    const res = await as(w, w.admin, { mailer, accounts, ...EACH, ...ROOMY })
      .post('/invites')
      .send({ emails });

    expect(mailer.asked.toSorted()).toEqual(emails.toSorted());
    expect(mailsOf(res.body)).toEqual(allSent(7));
    expect(accounts.asked).toHaveLength(7);
    expect(messages()).not.toContain('invite mail failed');
    expect(messages()).not.toContain('invite mails cut short');
    expect(messages()).not.toContain('invite account failed');
  });

  it('makes every account before the first mail goes out', async () => {
    const order: string[] = [];
    const mailer: Mailer = {
      configured: true,
      send: () => Promise.resolve(void order.push('mail')).then(() => SENT),
    };
    const accounts = accountsThat(async () => {
      await sleep(50);
      order.push('account');
    });

    await as(w, w.admin, { mailer, accounts })
      .post('/invites')
      .send({ emails: addresses(3) });

    expect(order).toEqual(['account', 'account', 'account', 'mail', 'mail', 'mail']);
  });
});

describe('POST /invites when the sign-in server never answers', () => {
  const QUICK = { accountTimeoutMs: 100, accountBatchTimeoutMs: 250 };

  it('sends every invite all the same, and tells no mail as failed', async () => {
    const mailer = mailerTaking(0);
    const emails = addresses(7);
    const started = Date.now();

    const res = await as(w, w.admin, { mailer, accounts: accountsThat(never), ...QUICK })
      .post('/invites')
      .send({ emails });

    expect(Date.now() - started).toBeLessThan(3000);
    expect(res.status).toBe(200);
    expect(mailsOf(res.body)).toEqual(allSent(7));
    expect(res.body.results.every((result: object) => !('link' in result))).toBe(true);
    expect(messages()).not.toContain('invite mail failed');
    expect(messages()).not.toContain('invite mails cut short');
  });

  it('logs each account as failed by ids, with why, and nothing else', async () => {
    const emails = addresses(7);

    const res = await as(w, w.admin, { accounts: accountsThat(never), ...QUICK })
      .post('/invites')
      .send({ emails });

    const failed = w.logged.filter((line) => line.msg === 'invite account failed');
    const ids = InvitesResponse.parse(res.body).results.map((result) => result.personId);
    expect(failed.map((line) => line.personId).toSorted()).toEqual(ids.toSorted());
    for (const line of failed) {
      // Who it is about, who asked, and a fixed word for why: nothing the sign-in server said.
      expect(Object.keys(line).toSorted()).toEqual(
        ['inviteId', 'level', 'msg', 'personId', 'reason', 'reqId', 'userId'].toSorted(),
      );
      expect(['DEADLINE', 'SKIPPED']).toContain(line.reason);
    }
    expect(JSON.stringify(w.logged)).not.toMatch(new RegExp(emails.join('|')));
  });

  it('stops asking for accounts once their time for the list is up, and still mails everyone', async () => {
    const mailer = mailerTaking(0);
    const accounts = accountsThat(never);

    const res = await as(w, w.admin, { mailer, accounts, ...QUICK })
      .post('/invites')
      .send({ emails: addresses(40) });

    // Five workers normally start three rounds in 250 ms. An early timer can let each start one more.
    expect(accounts.asked.length).toBeLessThanOrEqual(20);
    expect(mailsOf(res.body)).toEqual(allSent(40));
    expect(w.logged.filter((line) => line.reason === 'SKIPPED').length).toBeGreaterThanOrEqual(20);
  });

  it('is not troubled by an account that fails after its time was up', async () => {
    const accounts = accountsThat(async () => {
      await sleep(200);
      throw new Error('too late to matter');
    });

    const res = await as(w, w.admin, { accounts, ...QUICK })
      .post('/invites')
      .send({ emails: addresses(2) });
    await sleep(300);

    expect(mailsOf(res.body)).toEqual(allSent(2));
    expect(w.logged.filter((line) => line.msg === 'invite account failed')).toHaveLength(2);
  });
});

describe('POST /invites when the sign-in server fails at once', () => {
  it('says why in the log, and sends the invite', async () => {
    const accounts = accountsThat(() => Promise.reject(new Error('refused')));

    const res = await as(w, w.admin, { accounts })
      .post('/invites')
      .send({ emails: addresses(1) });

    expect(mailsOf(res.body)).toEqual(['sent']);
    expect(w.logged).toContainEqual(
      expect.objectContaining({ level: 'warn', msg: 'invite account failed', reason: 'ERROR' }),
    );
  });
});

describe('POST /people/:id/invite/resend when the sign-in server never answers', () => {
  it('mails the link within bounded time, with the mail its full time', async () => {
    const byHand = await seedPerson(w.t.db, w.org);
    const wiring = {
      mailer: mailerTaking(150),
      accounts: accountsThat(never),
      accountTimeoutMs: 100,
      sendTimeoutMs: 200,
    };
    const started = Date.now();

    const res = await as(w, w.admin, wiring).post(`/people/${byHand}/invite/resend`);

    expect(Date.now() - started).toBeLessThan(2000);
    expect(res.body).toMatchObject({ mail: 'sent' });
    expect(res.body).not.toHaveProperty('link');
    expect(w.logged).toContainEqual(
      expect.objectContaining({
        msg: 'invite account failed',
        personId: byHand,
        reason: 'DEADLINE',
      }),
    );
    expect(messages()).not.toContain('invite mail failed');
  });
});
