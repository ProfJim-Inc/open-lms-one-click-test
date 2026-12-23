import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Role } from '@open-lms/contracts';
import {
  aMinuteLater,
  as,
  invited,
  mailTo,
  openInviteWorld,
  type InviteWorld,
} from '../../__tests__/invites.js';
import { giveRoleRow } from '../../__tests__/people.js';
import { type SignInAccounts } from '../../invites/accounts.js';

const CODE = 'Have an authenticator app ready';
const PASSWORD = 'Create a password, add your name';
const making: SignInAccounts = {
  ensureFor: () => Promise.resolve(),
  firstPassword: {
    stateOf: () => Promise.resolve('needs_password'),
    choose: () => Promise.resolve({ ok: true }),
  },
};

let w: InviteWorld;

beforeAll(async () => {
  w = await openInviteWorld();
});

afterAll(async () => {
  await w.close();
});

beforeEach(() => vi.stubEnv('REQUIRE_ADMIN_MFA', 'true'));
afterEach(() => vi.unstubAllEnvs());

const inviteAs = (role?: Role) => invited(w, w.itAdmin, role ? { role } : {});

/** The text of the mail a resend sends, on an install with these accounts. */
async function resent(person: { personId: string; email: string }, accounts?: SignInAccounts) {
  await aMinuteLater(w, person.personId);
  const res = await as(w, w.itAdmin, accounts ? { accounts } : {}).post(
    `/people/${person.personId}/invite/resend`,
  );
  expect(res.status).toBe(200);
  return mailTo(w, person.email)?.text;
}

describe('the role an invite mail names', () => {
  it.each([
    [undefined, 'as a learner.', false],
    ['author', 'as a creator.', false],
    ['manager', 'as a manager.', false],
    ['admin', 'as an admin.', true],
    ['it_admin', 'as an IT admin.', true],
    ['auditor', 'as an auditor.', true],
  ] as const)('is the one of the invite: %s', async (role, named, code) => {
    const { email } = await inviteAs(role);

    const text = mailTo(w, email)?.text ?? '';
    expect(text).toContain(`You're joining ${named}`);
    expect(text.includes(CODE)).toBe(code);
  });

  it('says nothing about a code on an install that asks admins for none', async () => {
    vi.stubEnv('REQUIRE_ADMIN_MFA', 'false');
    const { email } = await inviteAs('admin');

    const text = mailTo(w, email)?.text;
    expect(text).toContain("You're joining as an admin.");
    expect(text).not.toContain(CODE);
  });

  it('is, on a resend, the strongest one the person holds now', async () => {
    const person = await inviteAs('manager');
    await giveRoleRow(w.t, w.org, person.personId, 'admin');

    const text = await resent(person);

    expect(text).toContain("You're joining as an admin.");
    expect(text).toContain(CODE);
  });

  it('is, on a second invite without a role, the one the person already waits with', async () => {
    const { personId, email } = await inviteAs('admin');
    await aMinuteLater(w, personId);

    const res = await as(w, w.itAdmin)
      .post('/invites')
      .send({ emails: [email] });

    expect(res.status).toBe(200);
    expect(w.mailer.sent.filter(({ to }) => to === email)).toHaveLength(2);
    const text = mailTo(w, email)?.text;
    expect(text).toContain("You're joining as an admin.");
    expect(text).toContain(CODE);
  });

  it('stays the learner line on a resend to someone with no role', async () => {
    expect(await resent(await inviteAs())).toContain("You're joining as a learner.");
  });
});

describe('the password line of an invite mail', () => {
  it('is there only where the person chooses a password through the link', async () => {
    const person = await inviteAs();

    expect(mailTo(w, person.email)?.text).not.toContain(PASSWORD);
    expect(await resent(person, making)).toContain(PASSWORD);
  });
});
