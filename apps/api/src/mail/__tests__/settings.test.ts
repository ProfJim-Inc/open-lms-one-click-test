import { describe, expect, it } from 'vitest';
import { mailSettings } from '../settings.js';

const FULL = {
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '587',
  SMTP_USER: 'mailer',
  SMTP_PASSWORD: 'not-a-real-one',
  MAIL_FROM: 'Harbour School <no-reply@example.com>',
  LMS_WEB_URL: 'https://lms.test',
};
const without = (...names: (keyof typeof FULL)[]) =>
  Object.fromEntries(Object.entries(FULL).filter(([name]) => !names.includes(name as never)));

describe('mailSettings', () => {
  it('is not set up when no mail setting is given, which is a way to run', () => {
    expect(mailSettings({})).toBeUndefined();
    expect(mailSettings({ LMS_WEB_URL: 'https://lms.test' })).toBeUndefined();
  });

  it('takes empty settings for settings that are not given', () => {
    expect(mailSettings({ SMTP_HOST: '', SMTP_PORT: ' ', MAIL_FROM: '' })).toBeUndefined();
  });

  it('reads a full set', () => {
    expect(mailSettings(FULL)).toEqual({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      user: 'mailer',
      password: 'not-a-real-one',
      from: 'Harbour School <no-reply@example.com>',
    });
  });

  it('is fully set up without a user and password, as a relay with no login is', () => {
    expect(mailSettings(without('SMTP_USER', 'SMTP_PASSWORD'))).toEqual({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      from: 'Harbour School <no-reply@example.com>',
    });
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('reads SMTP_SECURE=%s', (given, secure) => {
    expect(mailSettings({ ...FULL, SMTP_SECURE: given })?.secure).toBe(secure);
  });

  it('uses TLS from the first byte on port 465 unless told otherwise', () => {
    expect(mailSettings({ ...FULL, SMTP_PORT: '465' })?.secure).toBe(true);
    expect(mailSettings({ ...FULL, SMTP_PORT: '465', SMTP_SECURE: 'false' })?.secure).toBe(false);
  });

  it.each([
    ['only a host', { SMTP_HOST: 'smtp.example.com' }, 'SMTP_PORT, MAIL_FROM'],
    ['no host', without('SMTP_HOST'), 'SMTP_HOST'],
    ['no port', without('SMTP_PORT'), 'SMTP_PORT'],
    ['no sender', without('MAIL_FROM'), 'MAIL_FROM'],
    ['only a sender', { MAIL_FROM: 'no-reply@example.com' }, 'SMTP_HOST, SMTP_PORT'],
    ['only SMTP_SECURE', { SMTP_SECURE: 'true' }, 'SMTP_HOST, SMTP_PORT, MAIL_FROM'],
  ])('refuses half a set: %s', (_what, env, missing) => {
    expect(() => mailSettings(env)).toThrow(
      `Mail is half set up: ${missing} missing. Set all of SMTP_HOST, SMTP_PORT and MAIL_FROM, or none of the mail settings.`,
    );
  });

  it.each([
    ['a user without a password', without('SMTP_PASSWORD')],
    ['a password without a user', without('SMTP_USER')],
  ])('refuses %s', (_what, env) => {
    expect(() => mailSettings(env)).toThrow(
      'SMTP_USER and SMTP_PASSWORD go together: set both, or neither for a server with no login',
    );
  });

  it.each(['0', '65536', '25.5', 'smtp', '-1'])('refuses a port of %s', (port) => {
    expect(() => mailSettings({ ...FULL, SMTP_PORT: port })).toThrow(
      'SMTP_PORT must be a whole number from 1 to 65535',
    );
  });

  it('refuses a SMTP_SECURE that is neither true nor false', () => {
    expect(() => mailSettings({ ...FULL, SMTP_SECURE: 'yes' })).toThrow(
      'SMTP_SECURE must be true or false',
    );
  });

  it.each([
    'no address here',
    'Harbour <no-reply@example.com>\r\nBcc: x@example.com',
    'no-reply@',
    '<>',
  ])('refuses a sender of %j', (from) => {
    expect(() => mailSettings({ ...FULL, MAIL_FROM: from })).toThrow(
      'MAIL_FROM must be an address such as no-reply@example.com, or a name with one: Name <no-reply@example.com>',
    );
  });

  it('refuses a host that is an address with a scheme or a path', () => {
    expect(() => mailSettings({ ...FULL, SMTP_HOST: 'smtp://smtp.example.com/x' })).toThrow(
      'SMTP_HOST must be a host name or an IP address, without a scheme, port or path',
    );
  });

  it('needs the web address, which every link in a mail starts with', () => {
    expect(() => mailSettings(without('LMS_WEB_URL'))).toThrow(
      'LMS_WEB_URL is needed to send mail: set it to the public address of the web app',
    );
  });

  it.each([
    ['a script', 'javascript:alert(1)', 'LMS_WEB_URL is not an http(s) address'],
    [
      'an address with a password',
      'https://someone:s-e-c-r-e-t@lms.test',
      'LMS_WEB_URL must not hold a username or password',
    ],
  ])('refuses a web address that is %s', (_what, value, message) => {
    expect(() => mailSettings({ ...FULL, LMS_WEB_URL: value })).toThrow(message);
  });

  it.each(['lms.test', 'http://localhost:3000', 'https://lms.test/learn/'])(
    'takes a web address of %s',
    (value) => {
      expect(mailSettings({ ...FULL, LMS_WEB_URL: value })).toBeDefined();
    },
  );

  it('never repeats a value in what it refuses with', () => {
    const tell = (env: Record<string, string>) => {
      try {
        mailSettings(env);
        return '';
      } catch (err) {
        return (err as Error).message;
      }
    };
    const messages = [
      tell({ ...FULL, SMTP_PORT: 'p-0-r-t' }),
      tell({ ...FULL, MAIL_FROM: 's-e-n-d-e-r' }),
      tell({ ...FULL, SMTP_HOST: 'h/o/s/t' }),
      tell(without('SMTP_USER')),
      tell({ ...FULL, LMS_WEB_URL: 'w-e-b://x' }),
    ].join(' ');
    for (const value of ['p-0-r-t', 's-e-n-d-e-r', 'h/o/s/t', 'w-e-b', FULL.SMTP_PASSWORD]) {
      expect(messages).not.toContain(value);
    }
  });
});
