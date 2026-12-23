import { describe, expect, it } from 'vitest';
import { createLogger } from '../create-logger.js';
import { REDACT_PATHS, REDACTED } from '../redact-paths.js';
import { captureLogs } from '../testing.js';

const CENSOR = '[Redacted]';
const SECRET = 'do-not-log';

/** Splits `a.b["c-d"]` into ['a', 'b', 'c-d'], with `*` standing for any key. */
const segments = (path: string): string[] =>
  (path.match(/[^.[\]"]+/g) ?? []).map((s) => (s === '*' ? 'any' : s));

const nest = (keys: string[], value: unknown): Record<string, unknown> =>
  keys.reduceRight<unknown>((inner, key) => ({ [key]: inner }), value) as Record<string, unknown>;

const dig = (obj: unknown, keys: string[]): unknown =>
  keys.reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], obj);

function logOnce(obj: Record<string, unknown>): Record<string, unknown> {
  const capture = captureLogs();
  createLogger({ service: 'test', destination: capture.stream }).info(obj, 'line');
  const [line] = capture.lines();
  return line ?? {};
}

describe('redaction table', () => {
  it('covers emails, headers, tokens, passwords and packet context', () => {
    expect(Object.keys(REDACTED)).toEqual([
      'emails',
      'headers',
      'tokens',
      'passwords',
      'packetContext',
    ]);
  });

  it.each(REDACT_PATHS)('censors %s', (path) => {
    const keys = segments(path);
    expect(dig(logOnce(nest(keys, SECRET)), keys)).toBe(CENSOR);
  });
});

describe('redaction examples', () => {
  it.each([
    ['an email', { user: { id: 'u1', email: 'a@example.org' } }, ['user', 'email']],
    [
      'an auth header',
      { req: { headers: { authorization: 'Bearer x' } } },
      ['req', 'headers', 'authorization'],
    ],
    ['a cookie header', { headers: { cookie: 'sid=1' } }, ['headers', 'cookie']],
    ['a token', { session: { accessToken: 'abc' } }, ['session', 'accessToken']],
    ['a password', { password: 'hunter2' }, ['password']],
    [
      'packet context',
      { packet: { id: 'p1', context: { notes: 'private' } } },
      ['packet', 'context'],
    ],
  ])('removes %s', (_name, obj, keys) => {
    expect(dig(logOnce(obj), keys)).toBe(CENSOR);
  });

  it('keeps the fields around a secret', () => {
    const line = logOnce({
      user: { id: 'u1', email: 'a@example.org' },
      packet: { id: 'p1', context: {} },
    });
    expect(line).toMatchObject({ user: { id: 'u1' }, packet: { id: 'p1' } });
  });
});
