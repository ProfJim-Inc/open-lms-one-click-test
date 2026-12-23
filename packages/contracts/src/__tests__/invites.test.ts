import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '../api.js';
import {
  INVITE_ACCEPTED,
  INVITE_ACCOUNTS,
  INVITE_LIMITS,
  INVITE_PASSWORD_ERRORS,
  INVITE_PASSWORD_PATHS,
  InviteOpenParams,
  InviteOpenResponse,
  InvitePasswordBody,
  InvitePasswordResponse,
  InviteResendResponse,
  InviteResult,
  InvitesBody,
  InvitesResponse,
  MailStatusResponse,
  PersonInvite,
} from '../invites.js';

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01';
const AT = '2026-12-21T10:00:00.000Z';
const LINK = 'https://lms.test/invite/abc';
const ok = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('InvitesBody', () => {
  it('takes addresses alone, which invites learners', () => {
    expect(InvitesBody.parse({ emails: ['ada@example.com'] })).toEqual({
      emails: ['ada@example.com'],
    });
  });

  it('keeps an address as typed, so each one gets its own outcome', () => {
    const emails = ['  Ada@Example.COM ', 'not an address', ''];
    expect(InvitesBody.parse({ emails }).emails).toEqual(emails);
  });

  it('reads a unit id in any case as the lower-case id', () => {
    const body = { emails: ['ada@example.com'], role: 'manager', unitId: ID.toUpperCase() };
    expect(InvitesBody.parse(body)).toEqual({ ...body, unitId: ID });
  });

  it.each([
    ['no addresses', { emails: [] }],
    ['no list at all', {}],
    ['more than 100 addresses', { emails: Array(101).fill('ada@example.com') }],
    ['an entry longer than any address', { emails: ['a'.repeat(INVITE_LIMITS.entry + 1)] }],
    ['an entry that is not text', { emails: [7] }],
    ['a role outside the list', { emails: ['ada@example.com'], role: 'learner' }],
    ['a unit id that is not an id', { emails: ['ada@example.com'], unitId: 'sales' }],
    ['a field it does not know', { emails: ['ada@example.com'], displayName: 'Ada' }],
  ])('refuses %s', (_what, value) => {
    expect(ok(InvitesBody, value)).toBe(false);
  });

  it('takes 100 addresses, the most', () => {
    expect(ok(InvitesBody, { emails: Array(INVITE_LIMITS.emails).fill('ada@example.com') })).toBe(
      true,
    );
  });
});

describe('InvitesResponse', () => {
  it.each([
    [{ email: 'ada@example.com', outcome: 'invited', personId: ID, mail: 'sent' }],
    [{ email: 'ada@example.com', outcome: 'invited', personId: ID, mail: 'failed', link: LINK }],
    [
      {
        email: 'ada@example.com',
        outcome: 'invited',
        personId: ID,
        mail: 'not_configured',
        link: LINK,
      },
    ],
    [{ email: 'ada@example.com', outcome: 'already_member', personId: ID }],
    [{ email: 'ada@example.com', outcome: 'already_member', personId: ID, deactivated: true }],
    [
      {
        email: 'ada@example.com',
        outcome: 'already_member',
        personId: ID,
        deactivated: true,
        hasSignedIn: true,
        canReactivate: false,
      },
    ],
    [{ email: 'not an address', outcome: 'invalid' }],
  ])('takes the result %o', (result) => {
    expect(InvitesResponse.parse({ results: [result] })).toEqual({ results: [result] });
  });

  it.each([
    ['an outcome outside the list', { email: 'a@example.com', outcome: 'queued' }],
    ['a mail outcome outside the list', { email: 'a@example.com', outcome: 'invited', mail: 'x' }],
    [
      'a deactivated mark that is not yes or no',
      { email: 'a@example.com', outcome: 'already_member', deactivated: 'yes' },
    ],
    [
      'a signed-in mark that is not yes or no',
      { email: 'a@example.com', outcome: 'already_member', deactivated: true, hasSignedIn: 1 },
    ],
    [
      'a may-reactivate mark that is not yes or no',
      { email: 'a@example.com', outcome: 'already_member', deactivated: true, canReactivate: 'no' },
    ],
  ])('refuses %s', (_what, result) => {
    expect(ok(InviteResult, result)).toBe(false);
  });

  it('drops a field the shape does not name, such as the token', () => {
    const result = { email: 'ada@example.com', outcome: 'invalid' };
    expect(InviteResult.parse({ ...result, token: 'abc' })).toEqual(result);
  });
});

describe('PersonInvite', () => {
  const invite = { sentAt: AT, expiresAt: AT, sendCount: 1, mail: 'sent' };

  it('holds when the link was made, when it runs out and how the mail went', () => {
    expect(PersonInvite.parse(invite)).toEqual(invite);
  });

  it.each([
    ['a send count of zero', { ...invite, sendCount: 0 }],
    ['a time that is not a time', { ...invite, sentAt: 'yesterday' }],
    ['no mail outcome', { ...invite, mail: undefined }],
  ])('refuses %s', (_what, value) => {
    expect(ok(PersonInvite, value)).toBe(false);
  });
});

describe('InviteResendResponse', () => {
  const answer = { mail: 'sent', sentAt: AT, nextResendAt: AT };

  it('says how the mail went and when the next one is allowed', () => {
    expect(InviteResendResponse.parse(answer)).toEqual(answer);
  });

  it('carries the link when the mail did not go out', () => {
    const failed = { ...answer, mail: 'failed', link: LINK };
    expect(InviteResendResponse.parse(failed)).toEqual(failed);
  });

  it('refuses an answer without the next time', () => {
    expect(ok(InviteResendResponse, { mail: 'sent', sentAt: AT })).toBe(false);
  });
});

// One fact about the install, so a screen need not tell the admin to make accounts by hand.
describe('whether the install makes sign-in accounts', () => {
  const sent = { results: [] };
  const resent = { mail: 'sent', sentAt: AT, nextResendAt: AT };

  it('is told on the answer to an invite and to a resend, as true or false', () => {
    for (const makesAccounts of [true, false]) {
      expect(InvitesResponse.parse({ ...sent, makesAccounts })).toEqual({ ...sent, makesAccounts });
      expect(InviteResendResponse.parse({ ...resent, makesAccounts })).toEqual({
        ...resent,
        makesAccounts,
      });
    }
  });

  it('may be left out, as an install that makes none leaves it', () => {
    expect(InvitesResponse.parse(sent)).toEqual(sent);
    expect(InviteResendResponse.parse(resent)).toEqual(resent);
  });

  it.each(['yes', 1, null, { on: true }])('is nothing but a boolean: not %j', (makesAccounts) => {
    expect(ok(InvitesResponse, { ...sent, makesAccounts })).toBe(false);
    expect(ok(InviteResendResponse, { ...resent, makesAccounts })).toBe(false);
  });
});

describe('opening a link', () => {
  const answer = { organisationName: 'Acme School', email: 'ada@example.com', landing: '/admin' };

  it.each(['/admin', '/'])('lands on %s', (landing) => {
    expect(InviteOpenResponse.parse({ ...answer, landing })).toEqual({ ...answer, landing });
  });

  it('refuses a landing that is not one of the two', () => {
    expect(ok(InviteOpenResponse, { ...answer, landing: 'https://elsewhere.example.com' })).toBe(
      false,
    );
  });

  it('reads any short text as a token, so a cut link is answered like a stale one', () => {
    expect(ok(InviteOpenParams, { token: 'cut-short' })).toBe(true);
    expect(ok(InviteOpenParams, { token: 'a'.repeat(INVITE_LIMITS.token + 1) })).toBe(false);
  });

  it('is still read without the account, as an API from before it answers', () => {
    expect(InviteOpenResponse.parse(answer)).toEqual(answer);
  });

  it.each(['none', 'needs_password', 'ready'])('says the sign-in account is %s', (account) => {
    expect(InviteOpenResponse.parse({ ...answer, account })).toEqual({ ...answer, account });
  });

  it('knows exactly these three account states, and refuses any other', () => {
    expect(INVITE_ACCOUNTS).toEqual(['none', 'needs_password', 'ready']);
    expect(ok(InviteOpenResponse, { ...answer, account: 'locked' })).toBe(false);
  });
});

describe('a link whose invite was accepted', () => {
  it('is told apart from every other link that does not work by one detail', () => {
    expect(INVITE_ACCEPTED).toEqual({ path: 'invite', message: 'accepted' });
  });
});

describe('choosing the first password', () => {
  const password = 'correct horse battery';

  it('takes a password, and nothing else', () => {
    expect(InvitePasswordBody.parse({ password })).toEqual({ password });
    expect(ok(InvitePasswordBody, { password, email: 'ada@example.com' })).toBe(false);
  });

  it('keeps the password as typed: a space at either end is part of it', () => {
    expect(InvitePasswordBody.parse({ password: ` ${password} ` }).password).toBe(` ${password} `);
  });

  it.each([
    ['no password', {}],
    ['a password that is not text', { password: 12345678 }],
    ['one shorter than the least', { password: 'a'.repeat(INVITE_LIMITS.passwordMin - 1) }],
    ['one longer than the most', { password: 'a'.repeat(INVITE_LIMITS.passwordMax + 1) }],
  ])('refuses %s', (_what, value) => {
    expect(ok(InvitePasswordBody, value)).toBe(false);
  });

  it('takes the shortest and the longest password', () => {
    expect(ok(InvitePasswordBody, { password: 'a'.repeat(INVITE_LIMITS.passwordMin) })).toBe(true);
    expect(ok(InvitePasswordBody, { password: 'a'.repeat(INVITE_LIMITS.passwordMax) })).toBe(true);
  });

  it('answers that the account is ready, and never the password', () => {
    expect(InvitePasswordResponse.parse({ account: 'ready', password })).toEqual({
      account: 'ready',
    });
    expect(ok(InvitePasswordResponse, { account: 'needs_password' })).toBe(false);
  });

  it('refuses with codes every failed request may carry', () => {
    expect(INVITE_PASSWORD_ERRORS).toEqual([
      'not_found',
      'conflict',
      'too_many_requests',
      'auth_unavailable',
    ]);
    for (const code of INVITE_PASSWORD_ERRORS) {
      expect(ERROR_CODES).toContain(code);
    }
  });

  it('names the password as the route helper names a field of the body', () => {
    expect(INVITE_PASSWORD_PATHS).toEqual({ password: 'body.password', account: 'account' });
  });
});

describe('MailStatusResponse', () => {
  it('says whether mail is set up, and nothing about how', () => {
    expect(MailStatusResponse.parse({ configured: false, host: 'smtp.example.com' })).toEqual({
      configured: false,
    });
  });
});

describe('limits', () => {
  it('keeps the limits where the web app can read them', () => {
    expect(INVITE_LIMITS).toMatchObject({ emails: 100, expiryDays: 7, resendSeconds: 60 });
    expect(INVITE_LIMITS).toMatchObject({ passwordMin: 8, passwordMax: 128 });
  });
});
