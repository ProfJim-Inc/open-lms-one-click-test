import { describe, expect, it } from 'vitest';
import { webOrigin } from '../web-origin.js';

const read = (value: string | undefined) => webOrigin({ LMS_WEB_URL: value });

describe('webOrigin', () => {
  it.each([
    ['a bare host, which gets https', 'lms.example.org', 'https://lms.example.org'],
    ['a bare host with a port', 'lms.example.org:8443', 'https://lms.example.org:8443'],
    ['plain http', 'http://localhost:3000', 'http://localhost:3000'],
    [
      'https with a path',
      'https://lms.example.org/learn/home?tab=1#top',
      'https://lms.example.org',
    ],
    ['a slash at the end', 'https://lms.example.org/', 'https://lms.example.org'],
    ['spaces around it', '  https://lms.example.org  ', 'https://lms.example.org'],
    ['capital letters', 'HTTPS://LMS.Example.org', 'https://lms.example.org'],
  ])('reads %s', (_what, value, origin) => {
    expect(read(value)).toBe(origin);
  });

  it.each([undefined, '', '   '])('is not set when given %j', (value) => {
    expect(read(value)).toBeUndefined();
  });

  it('does not read the address the host gives the API itself, which is not the web app', () => {
    expect(webOrigin({ RENDER_EXTERNAL_URL: 'https://api.example.org' })).toBeUndefined();
  });

  it.each([
    ['a script', 'javascript:alert(1)'],
    ['a script that looks like an address', 'javascript://lms.example.org/%0Aalert(1)'],
    ['another scheme', 'ftp://lms.example.org'],
    ['a file', 'file:///etc/hosts'],
    ['a scheme and nothing else', 'https://'],
    ['words', 'the web app'],
    ['a backslash', 'https:\\\\lms.example.org'],
  ])('refuses %s', (_what, value) => {
    expect(() => read(value)).toThrow('LMS_WEB_URL is not an http(s) address');
  });

  it.each([
    ['in a full address', 'https://someone:s-e-c-r-e-t@lms.example.org'],
    ['before a bare host', 'someone:s-e-c-r-e-t@lms.example.org'],
    ['with a name only', 'https://someone@lms.example.org'],
  ])('refuses a user name or password %s', (_what, value) => {
    expect(() => read(value)).toThrow('LMS_WEB_URL must not hold a username or password');
  });

  it.each(['javascript:alert(1)', 'https://someone:s-e-c-r-e-t@lms.example.org', 'f-t-p://x'])(
    'never repeats the value in what it refuses with: %s',
    (value) => {
      const message = (() => {
        try {
          return read(value) ?? '';
        } catch (err) {
          return (err as Error).message;
        }
      })();
      expect(message).toContain('LMS_WEB_URL');
      expect(message).not.toContain(value);
      expect(message).not.toContain('s-e-c-r-e-t');
    },
  );
});
