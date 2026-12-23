import { describe, expect, it } from 'vitest';
import { type LogEntry } from '../../http/request-context.js';
import { noMailer } from '../../mail/mailer.js';
import { noAccounts } from '../accounts.js';
import { closeMailer } from '../setup.js';
import { startInvites } from '../start.js';

const MAIL = { SMTP_HOST: '127.0.0.1', SMTP_PORT: '2526', MAIL_FROM: 'no-reply@lms.test' };

function start(env: Record<string, string>) {
  const logged: LogEntry[] = [];
  const run = () => startInvites(env, (entry) => logged.push(entry));
  return { logged, run };
}

describe('startInvites', () => {
  it('starts without mail, for the web app on this machine, while developing', () => {
    const { logged, run } = start({ NODE_ENV: 'development' });

    expect(run()).toEqual({
      mailer: noMailer,
      webOrigin: 'http://localhost:3000',
      accounts: noAccounts,
    });
    expect(logged).toEqual([]);
  });

  it('starts with mail and the public address when both are set', () => {
    const { logged, run } = start({ ...MAIL, LMS_WEB_URL: 'https://lms.test/' });

    const started = run();

    expect(started.mailer.configured).toBe(true);
    expect(started.webOrigin).toBe('https://lms.test');
    expect(logged).toEqual([]);
    closeMailer(started.mailer);
  });

  it.each([
    ['says nothing of where it runs, as the deployed image does', {}],
    ['says production', { NODE_ENV: 'production' }],
  ])('starts an install that %s and has no web address, with invites off', (_what, env) => {
    const { logged, run } = start(env);

    expect(run().webOrigin).toBeUndefined();
    expect(logged).toEqual([
      { level: 'warn', msg: 'invites are off: LMS_WEB_URL is not set on the API' },
    ]);
  });

  it.each([
    ['half the mail settings', { SMTP_HOST: 'smtp.example.com' }, /half set up/],
    ['mail without the web address', MAIL, /LMS_WEB_URL/],
    ['a web address that is not one', { LMS_WEB_URL: 'ftp://lms.test' }, /LMS_WEB_URL/],
  ])('stops the start for %s, with one line that says why', (_what, env, why) => {
    const { logged, run } = start(env);

    expect(run).toThrow('The invite settings cannot be used');
    expect(logged).toEqual([
      { level: 'error', msg: 'invite settings refused', reason: expect.stringMatching(why) },
    ]);
  });

  it('makes sign-in accounts when their settings are given, and none without them', () => {
    const accounts = {
      SIGN_IN_ACCOUNTS_URL: 'http://keycloak:8080',
      SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts',
      SIGN_IN_ACCOUNTS_CLIENT_SECRET: 'a-very-secret-value',
      SIGN_IN_ACCOUNTS_REALM: 'lms',
    };
    const on = start({ NODE_ENV: 'development', ...accounts });
    const off = start({ NODE_ENV: 'development' });

    expect(on.run().accounts.firstPassword).toBeDefined();
    expect(on.logged).toEqual([{ level: 'info', msg: 'invite accounts are on' }]);
    expect(off.run().accounts).toBe(noAccounts);
  });

  it('starts with no accounts, and a warning, when half their settings are given', () => {
    const { logged, run } = start({ NODE_ENV: 'development', SIGN_IN_ACCOUNTS_REALM: 'lms' });

    expect(run().accounts).toBe(noAccounts);
    expect(logged).toMatchObject([{ level: 'warn', msg: /^invite accounts are off: / }]);
  });

  it('stops the start for an accounts address that is not one', () => {
    const { logged, run } = start({
      NODE_ENV: 'development',
      SIGN_IN_ACCOUNTS_URL: 'not an address',
      SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts',
      SIGN_IN_ACCOUNTS_CLIENT_SECRET: 'a-very-secret-value',
      SIGN_IN_ACCOUNTS_REALM: 'lms',
    });

    expect(run).toThrow('The invite settings cannot be used');
    expect(logged).toEqual([
      {
        level: 'error',
        msg: 'invite settings refused',
        reason: expect.stringMatching(/SIGN_IN_ACCOUNTS_URL/),
      },
    ]);
    expect(JSON.stringify(logged)).not.toMatch(/not an address|a-very-secret-value/);
  });

  it('never writes a value of a setting', () => {
    const { logged, run } = start({ ...MAIL, SMTP_USER: 'mailer-login', LMS_WEB_URL: 'x y' });

    expect(run).toThrow();
    expect(JSON.stringify(logged)).not.toMatch(/mailer-login|x y|127\.0\.0\.1/);
  });
});
