import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { InviteResendResponse, InvitesResponse, type Role } from '@open-lms/contracts';
import { seedPerson } from '@open-lms/db/testing';
import {
  aMinuteLater,
  anAddress,
  as,
  inviteApp,
  invited,
  openInviteWorld,
  type InviteWorld,
} from '../../__tests__/invites.js';
import { giveRoleRow, seedPrincipal, seedSignedIn } from '../../__tests__/people.js';
import { type Principal } from '../../auth/principal.js';
import { type InvitedPerson, type SignInAccounts } from '../../invites/accounts.js';
import { inviteSetup } from '../../invites/setup.js';
import { noAccounts } from '../../invites/accounts.js';
import { startInvites } from '../../invites/start.js';

let w: InviteWorld;
/** Everyone an account was asked for, in full, in the order asked. */
const asked: InvitedPerson[] = [];
const recording: SignInAccounts = {
  ensureFor: (person) => Promise.resolve(void asked.push(person)),
};
const wired = { accounts: recording };

beforeAll(async () => {
  w = await openInviteWorld();
});

beforeEach(() => {
  vi.stubEnv('REQUIRE_ADMIN_MFA', 'true');
  asked.length = 0;
  w.logged.length = 0;
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  await w.close();
});

const invite = (emails: string[], by: Principal = w.admin) =>
  as(w, by, wired).post('/invites').send({ emails });
const resend = (id: string, by: Principal = w.admin) =>
  as(w, by, wired).post(`/people/${id}/invite/resend`);

describe('the sign-in account an invite asks for', () => {
  it('is asked once for each newly invited person, with who they are', async () => {
    const [first, second] = [anAddress(), anAddress()];

    const res = await invite([first, second]);

    const ids = (res.body.results as { personId: string }[]).map((result) => result.personId);
    expect([...asked].sort((a, b) => a.email.localeCompare(b.email))).toEqual(
      [
        { personId: ids[0], organisationId: w.org, email: first, secondStep: false },
        { personId: ids[1], organisationId: w.org, email: second, secondStep: false },
      ].sort((a, b) => a.email.localeCompare(b.email)),
    );
  });

  it('is asked again when the invite is sent again', async () => {
    const email = anAddress();
    const res = await invite([email]);
    const { personId } = res.body.results[0];
    await aMinuteLater(w, personId);

    await resend(personId);

    expect(asked).toEqual([
      { personId, organisationId: w.org, email, secondStep: false },
      { personId, organisationId: w.org, email, secondStep: false },
    ]);
  });

  it('is asked for someone added by hand when they get their first invite', async () => {
    const byHand = await seedPerson(w.t.db, w.org);

    await resend(byHand);

    expect(asked.map((person) => person.personId)).toEqual([byHand]);
  });

  it('is asked for nobody who is already a member, and for no address that is not one', async () => {
    const known = anAddress();
    await seedSignedIn(w.t, w.org, { email: known });
    const waiting = anAddress();
    await invite([waiting]);
    asked.length = 0;

    const res = await invite([known, waiting, 'not an address', 'x@']);

    expect(res.body.results.map((result: { outcome: string }) => result.outcome)).toEqual([
      'already_member',
      'already_member',
      'invalid',
      'invalid',
    ]);
    expect(asked).toEqual([]);
  });

  it('is not asked when a resend is refused as too soon', async () => {
    const res = await invite([anAddress()]);
    asked.length = 0;

    const again = await resend(res.body.results[0].personId);

    expect(again.status).toBe(429);
    expect(asked).toEqual([]);
  });

  it('is asked before the mail goes out, so the account is there when the link is opened', async () => {
    const order: string[] = [];
    const accounts: SignInAccounts = {
      ensureFor: () => Promise.resolve(void order.push('account')),
    };
    w.mail.result = () => {
      order.push('mail');
      return { outcome: 'sent' };
    };

    await as(w, w.admin, { accounts })
      .post('/invites')
      .send({ emails: [anAddress()] });
    w.mail.result = () => ({ outcome: 'sent' });

    expect(order).toEqual(['account', 'mail']);
  });
});

// Admins, IT admins and auditors are asked for a one-time code, and only an account that holds
// the sign-in server's role for it is ever asked. The accounts are told who needs it.
describe('whether the account is to be asked for a second step', () => {
  const steps = () => asked.map((person) => person.secondStep);
  const inviteAs = (role?: Role) =>
    as(w, w.itAdmin, wired)
      .post('/invites')
      .send({ emails: [anAddress()], ...(role ? { role } : {}) });

  it.each([
    ['a learner', undefined, false],
    ['a creator', 'author', false],
    ['a manager', 'manager', false],
    ['an admin', 'admin', true],
    ['an IT admin', 'it_admin', true],
    ['an auditor', 'auditor', true],
  ] as const)('an invite for %s says so', async (_who, role, secondStep) => {
    const res = await inviteAs(role);

    expect(res.body.results[0].outcome).toBe('invited');
    expect(steps()).toEqual([secondStep]);
  });

  it('an invite for an admin does not while the install asks admins for no code', async () => {
    vi.stubEnv('REQUIRE_ADMIN_MFA', 'false');

    expect((await inviteAs('admin')).body.results[0].outcome).toBe('invited');
    expect(steps()).toEqual([false]);
  });

  it('a resend goes by the roles the person holds now, not the ones they were invited with', async () => {
    const [becameAdmin, stayed] = [await inviteAs(), await inviteAs('manager')].map(
      (res) => res.body.results[0].personId as string,
    );
    await giveRoleRow(w.t, w.org, becameAdmin, 'it_admin');
    await aMinuteLater(w, becameAdmin);
    await aMinuteLater(w, stayed);
    asked.length = 0;

    await resend(becameAdmin, w.itAdmin);
    await resend(stayed, w.itAdmin);

    expect(steps()).toEqual([true, false]);
  });

  it('a first invite for someone added by hand goes by their roles too', async () => {
    const byHand = await seedPerson(w.t.db, w.org);
    await giveRoleRow(w.t, w.org, byHand, 'admin');

    await resend(byHand, w.itAdmin);

    expect(steps()).toEqual([true]);
  });
});

describe('an account that cannot be made', () => {
  const failing: SignInAccounts = {
    ensureFor: ({ email }) => Promise.reject(new Error(`the sign-in server refused ${email}`)),
  };

  it('does not fail the invite or its mail, and is logged as a warning by ids alone', async () => {
    const email = anAddress();

    const res = await as(w, w.admin, { accounts: failing })
      .post('/invites')
      .send({ emails: [email] });

    const { personId } = res.body.results[0];
    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([{ email, outcome: 'invited', personId, mail: 'sent' }]);
    expect(w.logged).toContainEqual(
      expect.objectContaining({ level: 'warn', msg: 'invite account failed', personId }),
    );
    expect(JSON.stringify(w.logged)).not.toContain(email);
  });

  it('does not fail a resend either', async () => {
    const first = await invited(w);
    await aMinuteLater(w, first.personId);

    const res = await as(w, w.admin, { accounts: failing }).post(
      `/people/${first.personId}/invite/resend`,
    );

    expect(res.status).toBe(200);
    expect(res.body.mail).toBe('sent');
  });
});

// Accounts are only ever made as a side effect of these routes, so who may call them decides
// who can cause one.
describe('who can cause a sign-in account to be made', () => {
  const callers: [string, Role[]][] = [
    ['a manager', ['manager']],
    ['a creator', ['author']],
    ['a learner', []],
  ];

  it.each(callers)(
    '%s gets 403 on every invite route, and no account is asked for',
    async (_who, roles) => {
      const caller = await seedPrincipal(w.t, w.org, ...roles);
      const waiting = await invited(w);
      await aMinuteLater(w, waiting.personId);
      asked.length = 0;

      const answers = await Promise.all([
        invite([anAddress()], caller),
        resend(waiting.personId, caller),
        as(w, caller, wired).post(`/people/${waiting.personId}/invite/cancel`),
      ]);

      expect(answers.map((res) => res.status)).toEqual([403, 403, 403]);
      expect(asked).toEqual([]);
    },
  );

  it('nobody without a sign-in gets further than 401, and no account is asked for', async () => {
    const res = await request(inviteApp(w, undefined, wired))
      .post('/invites')
      .send({ emails: [anAddress()] });

    expect(res.status).toBe(401);
    expect(asked).toEqual([]);
  });

  it.each([
    ['an admin', () => w.admin],
    ['an IT admin', () => w.itAdmin],
  ])('%s, who manages people, does', async (_who, caller) => {
    await invite([anAddress()], caller());

    expect(asked).toHaveLength(1);
  });

  it('opening a link asks for no account to be made', async () => {
    const first = await invited(w);
    asked.length = 0;

    await request(inviteApp(w, undefined, wired)).get(`/invites/open/${first.token}`);
    await request(inviteApp(w, undefined, wired))
      .post(`/invites/open/${first.token}/password`)
      .send({ password: 'correct horse battery' });

    expect(asked).toEqual([]);
  });
});

// A fact about the install for the screen that shows how an invite went, so it need not tell
// the admin to make accounts by hand. Nothing in it is about a person or an account.
describe('whether the answer says the install makes sign-in accounts', () => {
  const making: SignInAccounts = {
    ensureFor: () => Promise.resolve(),
    firstPassword: {
      stateOf: () => Promise.resolve('needs_password'),
      choose: () => Promise.resolve({ ok: true }),
    },
  };
  const failing: SignInAccounts = {
    ...making,
    ensureFor: () => Promise.reject(new Error('the sign-in server is down')),
  };
  const sendWith = (accounts: SignInAccounts, by: Principal = w.admin, emails = [anAddress()]) =>
    as(w, by, { accounts }).post('/invites').send({ emails });
  async function resendWith(accounts: SignInAccounts, by: Principal = w.admin) {
    const waiting = await invited(w);
    await aMinuteLater(w, waiting.personId);
    return as(w, by, { accounts }).post(`/people/${waiting.personId}/invite/resend`);
  }

  it('says so on an invite and on a resend when it does', async () => {
    const sent = await sendWith(making);
    const resent = await resendWith(making);

    expect([sent.status, resent.status]).toEqual([200, 200]);
    expect(InvitesResponse.parse(sent.body).makesAccounts).toBe(true);
    expect(InviteResendResponse.parse(resent.body).makesAccounts).toBe(true);
  });

  it.each([
    ['makes none', noAccounts],
    ['makes them without a password to choose', recording],
  ])('leaves it out on an install that %s', async (_what, accounts) => {
    const sent = await sendWith(accounts);
    const resent = await resendWith(accounts);

    expect([sent.status, resent.status]).toEqual([200, 200]);
    expect(sent.body).not.toHaveProperty('makesAccounts');
    expect(resent.body).not.toHaveProperty('makesAccounts');
  });

  it('is about the install, not about how this invite went', async () => {
    const nobody = await sendWith(making, w.admin, ['not an address']);
    const down = await sendWith(failing);

    expect(nobody.body).toEqual({ results: [expect.anything()], makesAccounts: true });
    expect(down.body.makesAccounts).toBe(true);
  });

  it.each([
    ['a manager', ['manager']],
    ['a creator', ['author']],
    ['a learner', []],
  ] as [string, Role[]][])('%s is refused and learns nothing of it', async (_who, roles) => {
    const caller = await seedPrincipal(w.t, w.org, ...roles);

    const answers = [await sendWith(making, caller), await resendWith(making, caller)];

    expect(answers.map((res) => res.status)).toEqual([403, 403]);
    expect(JSON.stringify(answers.map((res) => res.body))).not.toContain('makesAccounts');
  });
});

describe('an install with no account settings', () => {
  it('starts with the accounts that do nothing, and the app uses them', async () => {
    const started = startInvites({ NODE_ENV: 'test' }, () => undefined);
    const email = anAddress();

    const res = await as(w, w.admin, { accounts: started.accounts })
      .post('/invites')
      .send({ emails: [email] });

    expect(started.accounts).toBe(noAccounts);
    expect(inviteSetup({}).accounts).toBe(noAccounts);
    expect(res.body.results).toMatchObject([{ email, outcome: 'invited', mail: 'sent' }]);
    expect(w.logged.map((line) => line.msg)).toEqual(['invite sent', 'invite created']);
  });
});
