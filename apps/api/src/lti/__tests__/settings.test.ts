import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { windowLimiter } from '../context.js';
import { seal, unseal } from '../sealing.js';
import { bindCookiePath } from '../http.js';
import { ltiSettings } from '../settings.js';

const key = () => randomBytes(32).toString('base64');
const env = (overrides: Record<string, string> = {}) => ({
  LMS_PUBLIC_URL: 'https://lms.example.test/',
  LTI_KEY_ENCRYPTION_KEY: key(),
  ...overrides,
});

describe('LTI settings', () => {
  it('are on with an address and a 32-byte key, framed by the LMS by default', () => {
    const read = ltiSettings(env());
    expect(read).toMatchObject({
      ok: true,
      settings: {
        publicUrl: 'https://lms.example.test',
        allowHttpTools: false,
        frameAncestors: ['https://lms.example.test'],
      },
    });
  });

  it.each([
    [{ LMS_PUBLIC_URL: '' }, 'LMS_PUBLIC_URL'],
    [{ LMS_PUBLIC_URL: 'ftp://lms.example.test' }, 'LMS_PUBLIC_URL'],
    [{ LMS_PUBLIC_URL: 'https://user:pw@lms.example.test' }, 'LMS_PUBLIC_URL'],
    [{ LMS_PUBLIC_URL: 'https://lms.example.test/?a=1' }, 'LMS_PUBLIC_URL'],
    [{ LTI_KEY_ENCRYPTION_KEY: '' }, 'LTI_KEY_ENCRYPTION_KEY'],
    [{ LTI_KEY_ENCRYPTION_KEY: randomBytes(16).toString('base64') }, 'LTI_KEY_ENCRYPTION_KEY'],
    [{ LTI_KEY_ENCRYPTION_KEY_PREVIOUS: 'short' }, 'LTI_KEY_ENCRYPTION_KEY_PREVIOUS'],
    [{ LTI_FRAME_ANCESTORS: 'https://web.example.test/path' }, 'LTI_FRAME_ANCESTORS'],
  ])('are off, naming the setting and not its value, for %o', (overrides, name) => {
    const read = ltiSettings(env(overrides));
    expect(read.ok).toBe(false);
    if (!read.ok) {
      expect(read.problem.startsWith(name)).toBe(true);
      for (const value of Object.values(overrides).filter(Boolean)) {
        expect(read.problem).not.toContain(value);
      }
    }
  });

  it('need an https address unless the LMS is on this machine', () => {
    const plain = { LMS_PUBLIC_URL: 'http://lms.example.test' };
    expect(ltiSettings(env(plain)).ok).toBe(false);
    expect(ltiSettings(env({ ...plain, LTI_ALLOW_HTTP_TOOLS: 'true' })).ok).toBe(false);
    expect(ltiSettings(env({ LMS_PUBLIC_URL: 'http://localhost:4000' })).ok).toBe(true);
  });

  it('allow http tools only when told exactly', () => {
    const on = ltiSettings(env({ LTI_ALLOW_HTTP_TOOLS: 'true' }));
    const typo = ltiSettings(env({ LTI_ALLOW_HTTP_TOOLS: 'yes' }));
    expect(on.ok && on.settings.allowHttpTools).toBe(true);
    expect(typo.ok && typo.settings.allowHttpTools).toBe(false);
  });
});

describe('sealing a platform key', () => {
  const current = randomBytes(32);
  const previous = randomBytes(32);

  it('opens with the key and kid it was sealed with', () => {
    const sealed = seal('{"d":"secret"}', 'kid-1', current);
    expect(sealed).toMatch(/^v1\./);
    expect(sealed).not.toContain('secret');
    expect(unseal(sealed, 'kid-1', { current })).toBe('{"d":"secret"}');
  });

  it('does not open under another kid, another key, or changed', () => {
    const sealed = seal('{"d":"secret"}', 'kid-1', current);
    expect(unseal(sealed, 'kid-2', { current })).toBeUndefined();
    expect(unseal(sealed, 'kid-1', { current: previous })).toBeUndefined();
    const parts = sealed.split('.');
    parts[3] = Buffer.from('changed').toString('base64url');
    expect(unseal(parts.join('.'), 'kid-1', { current })).toBeUndefined();
    parts[4] = parts[4].slice(0, 4);
    expect(unseal(parts.join('.'), 'kid-1', { current })).toBeUndefined();
  });

  it('opens a key sealed under the previous key after the install changes keys', () => {
    const sealed = seal('{"d":"old"}', 'kid-1', previous);
    expect(unseal(sealed, 'kid-1', { current, previous })).toBe('{"d":"old"}');
  });
});

describe('the launch cookie', () => {
  it('is sent to the LTI endpoints wherever the LMS is served from', () => {
    expect(bindCookiePath('https://lms.example.test')).toBe('/lti');
    expect(bindCookiePath('https://example.test/lms')).toBe('/lms/lti');
  });
});

describe('the token rate limit', () => {
  it('allows so many a window per tool, then none until the next window', () => {
    let now = 0;
    const allow = windowLimiter(2, 60_000, () => now);
    expect([allow('a'), allow('a'), allow('a'), allow('b')]).toEqual([true, true, false, true]);
    now = 60_000;
    expect(allow('a')).toBe(true);
  });
});
