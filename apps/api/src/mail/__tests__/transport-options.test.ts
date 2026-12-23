import { describe, expect, it } from 'vitest';
import { type SmtpSettings } from '../settings.js';
import { MAX_REQUEUES, transportOptions } from '../transport-options.js';

const REMOTE = 'smtp.example.org';
const LOGIN = { user: 'mailer', password: 'not-a-real-one' };

const optionsFor = (extra: Partial<SmtpSettings>) =>
  transportOptions({ host: REMOTE, port: 587, secure: false, from: 'no-reply@lms.test', ...extra });

describe('transportOptions', () => {
  it.each([
    ['a remote relay with no login', { host: REMOTE }, { secure: false, requireTLS: true }],
    [
      'a remote server with a login',
      { host: REMOTE, ...LOGIN },
      { secure: false, requireTLS: true },
    ],
    ['a catcher on this machine', { host: 'localhost' }, { secure: false, requireTLS: false }],
    [
      'a server on this machine with a login',
      { host: 'localhost', ...LOGIN },
      { secure: false, requireTLS: true },
    ],
    [
      'TLS from the first byte, remote',
      { host: REMOTE, secure: true, port: 465 },
      { secure: true, requireTLS: false },
    ],
    [
      'TLS from the first byte, on this machine',
      { host: '127.0.0.1', secure: true, port: 465 },
      { secure: true, requireTLS: false },
    ],
  ])('encrypts as it should for %s', (_what, settings, encryption) => {
    expect(optionsFor(settings)).toMatchObject(encryption);
  });

  it.each([
    'localhost',
    'LOCALHOST',
    'mail.localhost',
    'catcher.dev.localhost',
    '127.0.0.1',
    '127.8.9.10',
    '::1',
    '[::1]',
    '[0:0:0:0:0:0:0:1]',
  ])('lets mail go unencrypted to %s, which is this machine', (host) => {
    expect(optionsFor({ host }).requireTLS).toBe(false);
  });

  it.each([
    'localhost.example.org',
    'notlocalhost',
    'mailcatcher',
    '127.example.org',
    '127.0.0.1.example.org',
    '128.0.0.1',
    '10.0.0.5',
    '192.168.1.20',
    '[::2]',
    '[fd00::1]',
  ])('does not let mail go unencrypted to %s', (host) => {
    expect(optionsFor({ host }).requireTLS).toBe(true);
  });

  it('never turns off the upgrade or lets it fail quietly', () => {
    for (const host of [REMOTE, 'localhost']) {
      expect(optionsFor({ host })).not.toHaveProperty('ignoreTLS');
      expect(optionsFor({ host })).not.toHaveProperty('opportunisticTLS');
    }
  });

  it('gives the login only when there is one', () => {
    expect(optionsFor(LOGIN).auth).toEqual({ user: 'mailer', pass: 'not-a-real-one' });
    expect(optionsFor({})).not.toHaveProperty('auth');
  });

  it('keeps a few connections open, with every wait and every retry bounded', () => {
    expect(optionsFor({})).toMatchObject({
      host: REMOTE,
      port: 587,
      pool: true,
      maxConnections: 5,
      maxRequeues: MAX_REQUEUES,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
    expect(MAX_REQUEUES).toBeGreaterThanOrEqual(0);
  });
});
