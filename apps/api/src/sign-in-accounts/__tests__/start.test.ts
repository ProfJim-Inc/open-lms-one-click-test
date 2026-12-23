import { describe, expect, it } from 'vitest';
import { type LogEntry } from '../../http/request-context.js';
import { noAccounts } from '../../invites/accounts.js';
import { startAccounts } from '../start.js';

const SET = {
  SIGN_IN_ACCOUNTS_URL: 'http://keycloak:8080',
  SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts',
  SIGN_IN_ACCOUNTS_CLIENT_SECRET: 'a-very-secret-value',
  OIDC_ISSUER: 'https://id.example.org/realms/lms',
};

function start(env: Record<string, string>) {
  const logged: LogEntry[] = [];
  return { logged, accounts: startAccounts(env, (entry) => logged.push(entry)) };
}

describe('startAccounts', () => {
  it('makes no accounts, and says nothing, when no setting is given', () => {
    const { accounts, logged } = start({ OIDC_ISSUER: SET.OIDC_ISSUER });

    expect(accounts).toBe(noAccounts);
    expect(accounts.firstPassword).toBeUndefined();
    expect(logged).toEqual([]);
  });

  it('makes accounts, with a first password, when every setting is known', () => {
    const { accounts, logged } = start(SET);

    expect(accounts).not.toBe(noAccounts);
    expect(accounts.firstPassword).toBeDefined();
    expect(logged).toEqual([{ level: 'info', msg: 'invite accounts are on' }]);
  });

  it.each([
    ['SIGN_IN_ACCOUNTS_URL'],
    ['SIGN_IN_ACCOUNTS_CLIENT_ID'],
    ['SIGN_IN_ACCOUNTS_CLIENT_SECRET'],
  ] as const)('makes none, as before, when only %s is missing, and warns once', (name) => {
    const { accounts, logged } = start({ ...SET, [name]: '' });

    expect(accounts).toBe(noAccounts);
    expect(logged).toEqual([
      { level: 'warn', msg: `invite accounts are off: ${name} is not set on the API` },
    ]);
  });

  it('names every missing setting in one line', () => {
    const { logged } = start({ SIGN_IN_ACCOUNTS_CLIENT_ID: 'lms-accounts' });

    expect(logged).toEqual([
      {
        level: 'warn',
        msg: 'invite accounts are off: SIGN_IN_ACCOUNTS_URL, SIGN_IN_ACCOUNTS_CLIENT_SECRET, SIGN_IN_ACCOUNTS_REALM are not set on the API',
      },
    ]);
  });

  it('never writes a value of a setting', () => {
    const on = start(SET);
    const half = start({ ...SET, SIGN_IN_ACCOUNTS_URL: '' });

    const written = JSON.stringify([...on.logged, ...half.logged]);
    expect(written).not.toMatch(/a-very-secret-value|lms-accounts|keycloak:8080|id\.example\.org/);
  });

  it('throws for an address that is not one, naming the setting', () => {
    expect(() => start({ ...SET, SIGN_IN_ACCOUNTS_URL: 'keycloak' })).toThrow(
      /SIGN_IN_ACCOUNTS_URL/,
    );
  });
});
