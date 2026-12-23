import { ApiError } from '../../errors.js';
import { describe, expect, it } from 'vitest';
import { fakeMailer, noMailer } from '../../mail/mailer.js';
import { noAccounts } from '../accounts.js';
import {
  linkAccepted,
  linkGone,
  noPasswordHere,
  nothingToCancel,
  passwordRefused,
  refuseBatch,
  relinkRefusal,
  signInServerDown,
  tooManyTries,
} from '../refusals.js';
import { closeMailer, inviteSetup, readySetup, webOriginOf } from '../setup.js';

describe('inviteSetup', () => {
  it('sends no mail and makes no account when nothing is given', async () => {
    const setup = inviteSetup();

    expect(setup.mailer).toBe(noMailer);
    expect(setup.accounts).toBe(noAccounts);
    expect(setup.webOrigin).toBe('http://localhost:3000');
    const person = { personId: 'p', organisationId: 'o', email: 'a@example.com', secondStep: true };
    await expect(setup.accounts.ensureFor(person)).resolves.toBeUndefined();
  });

  it('takes what it is given', () => {
    const mailer = fakeMailer();

    expect(inviteSetup({ mailer, webOrigin: 'https://lms.test' })).toMatchObject({
      mailer,
      webOrigin: 'https://lms.test',
      accounts: noAccounts,
    });
  });
});

describe('webOriginOf', () => {
  it('is the origin of the public web address, without its path', () => {
    expect(webOriginOf({ LMS_WEB_URL: 'https://learn.example.com/lms/' })).toBe(
      'https://learn.example.com',
    );
  });

  it('reads a bare host as the web app does, over https', () => {
    expect(webOriginOf({ LMS_WEB_URL: 'learn.example.com' })).toBe('https://learn.example.com');
  });

  // A deployed image may leave NODE_ENV unset, so only development and test mean this machine.
  it.each([
    [undefined, undefined],
    ['production', undefined],
    ['staging', undefined],
    ['development', 'http://localhost:3000'],
    ['test', 'http://localhost:3000'],
  ])('with no address set and NODE_ENV %s, links start with %s', (NODE_ENV, origin) => {
    expect(webOriginOf({ NODE_ENV })).toBe(origin);
    expect(webOriginOf({ NODE_ENV, LMS_WEB_URL: '  ' })).toBe(origin);
  });

  it.each([undefined, 'production', 'staging', 'development', 'test'])(
    'is the address it was told, whatever NODE_ENV %s says',
    (NODE_ENV) => {
      expect(webOriginOf({ NODE_ENV, LMS_WEB_URL: 'https://lms.test' })).toBe('https://lms.test');
    },
  );

  it.each(['ftp://learn.example.com', 'https://user:word@learn.example.com'])(
    'stops the start for %s',
    (value) => {
      expect(() => webOriginOf({ LMS_WEB_URL: value })).toThrow(/LMS_WEB_URL/);
    },
  );

  it('keeps the limits under the time the web app waits', () => {
    const { sendTimeoutMs, batchTimeoutMs } = inviteSetup();

    expect(sendTimeoutMs).toBe(10_000);
    expect(batchTimeoutMs).toBe(20_000);
    expect(batchTimeoutMs).toBeLessThan(30_000);
  });
});

describe('the time a sign-in account may take', () => {
  it('is five seconds for one, seven for all of a request, and its own: not the mail’s', () => {
    const setup = inviteSetup();

    expect(setup).toMatchObject({ accountTimeoutMs: 5000, accountBatchTimeoutMs: 7000 });
    expect(setup).toMatchObject({ sendTimeoutMs: 10_000, batchTimeoutMs: 20_000 });
    // The web app waits thirty seconds for an answer: accounts and mails together stay under it.
    expect(setup.accountBatchTimeoutMs + setup.batchTimeoutMs).toBeLessThan(30_000);
    expect(setup.accountTimeoutMs + setup.sendTimeoutMs).toBeLessThan(30_000);
  });
});

describe('the tries a first password gets', () => {
  it('are five in fifteen minutes for one invite, unless told otherwise', () => {
    expect(inviteSetup().passwordTries).toEqual({ most: 5, windowMs: 15 * 60 * 1000 });
    expect(inviteSetup({ passwordTries: { most: 2, windowMs: 1000 } }).passwordTries).toEqual({
      most: 2,
      windowMs: 1000,
    });
  });
});

describe('readySetup', () => {
  it('is the setup when it is known where links lead', () => {
    expect(readySetup(inviteSetup({ webOrigin: 'https://lms.test' })).webOrigin).toBe(
      'https://lms.test',
    );
  });

  it('refuses, naming the setting, when the install was never told its address', () => {
    const refused = caught(() => readySetup(inviteSetup({ webOrigin: undefined })));

    expect(refused.code).toBe('conflict');
    expect(refused.message).toContain('LMS_WEB_URL');
    expect(refused.details).toEqual([{ path: 'webAddress', message: 'not set' }]);
  });
});

describe('closeMailer', () => {
  it('ends what a mailer keeps open, and leaves one that keeps nothing alone', () => {
    let closed = 0;
    const keeping = { ...fakeMailer(), close: () => void (closed += 1) };

    closeMailer(keeping);
    closeMailer(noMailer);

    expect(closed).toBe(1);
  });
});

const caught = (run: () => unknown): ApiError => {
  try {
    run();
  } catch (err) {
    if (err instanceof ApiError) {
      return err;
    }
  }
  throw new Error('nothing was refused');
};

describe('why an invite is refused', () => {
  it.each([
    ['not_allowed', 'forbidden'],
    ['role_above_actor', 'forbidden'],
    ['above_actor', 'forbidden'],
    ['unit_not_found', 'not_found'],
    ['person_not_found', 'not_found'],
    ['deactivated', 'conflict'],
    ['busy', 'conflict'],
    ['email_taken', 'conflict'],
  ] as const)('a list refused as %s answers %s', (reason, code) => {
    expect(caught(() => refuseBatch(reason)).code).toBe(code);
  });

  it('tells a busy caller to try again', () => {
    expect(caught(() => refuseBatch('busy')).message).toMatch(/try again/i);
  });

  it.each([
    [{ ok: false, refused: 'no_invite' }, 'conflict'],
    [{ ok: false, refused: 'not_found' }, 'not_found'],
    [{ ok: false, refused: 'above_actor' }, 'forbidden'],
    [{ ok: false, refused: 'not_allowed' }, 'forbidden'],
  ] as const)('a resend refused as %o answers %s', (outcome, code) => {
    expect(relinkRefusal(outcome).code).toBe(code);
  });

  it('says when a resend that came too soon may be sent', () => {
    const nextAt = new Date('2026-12-23T10:01:00.000Z');

    const error = relinkRefusal({ ok: false, refused: 'too_soon', nextAt });

    expect(error.code).toBe('too_many_requests');
    expect(error.details).toEqual([{ path: 'nextResendAt', message: '2026-12-23T10:01:00.000Z' }]);
  });

  it('has one answer for a link that does not work, and one for nothing to cancel', () => {
    expect(linkGone()).toMatchObject({ code: 'not_found' });
    expect(linkGone().message).toBe(
      'This invite link is no longer valid. Ask your administrator for a new one.',
    );
    expect(nothingToCancel().code).toBe('conflict');
  });

  it('answers a link that was accepted under the same code, told apart by its detail', () => {
    expect(linkAccepted()).toMatchObject({
      code: 'not_found',
      status: 404,
      details: [{ path: 'invite', message: 'accepted' }],
    });
    expect(linkAccepted().message).not.toBe(linkGone().message);
  });

  it.each(['ready', 'none'] as const)(
    'answers a first password that cannot be chosen as a conflict that says %s',
    (account) => {
      expect(noPasswordHere(account)).toMatchObject({
        code: 'conflict',
        details: [{ path: 'account', message: account }],
      });
    },
  );

  it('answers a password the sign-in server refuses as input that is not valid', () => {
    expect(passwordRefused('Invalid password: minimum length 12.')).toMatchObject({
      code: 'validation_failed',
      details: [{ path: 'body.password', message: 'Invalid password: minimum length 12.' }],
    });
    expect(passwordRefused().details?.[0].message).toMatch(/does not accept this password/);
  });

  it('answers too many tries with 429, and a sign-in server that is down with 503 and no cause', () => {
    expect(tooManyTries()).toMatchObject({ code: 'too_many_requests', status: 429 });
    expect(signInServerDown()).toMatchObject({ code: 'auth_unavailable', status: 503 });
    expect(signInServerDown().cause).toBeUndefined();
  });
});
