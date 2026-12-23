import { describe, expect, it } from 'vitest';
import { contentSettings, originFor, packageOf, servesContent } from '../settings.js';

const ENV = {
  SCORM_CONTENT_ORIGIN: 'https://content.example.test',
  LMS_WEB_URL: 'https://lms.example.org',
};

describe('the content origin', () => {
  it('is off until it is set', () => {
    expect(contentSettings({})).toBeUndefined();
    expect(contentSettings({ ...ENV, SCORM_CONTENT_ORIGIN: '' })).toBeUndefined();
  });

  it('is the origin given, for the web app given', () => {
    expect(contentSettings(ENV)).toEqual({
      origin: 'https://content.example.test',
      webOrigin: 'https://lms.example.org',
      maxStateBytes: 10_000_000,
    });
  });

  it('has a limit on an attempt’s data that can be set, within reason', () => {
    const limit = (given: string) =>
      contentSettings({ ...ENV, SCORM_MAX_DATA_MB: given })?.maxStateBytes;
    expect(limit('')).toBe(10_000_000);
    expect(limit('25')).toBe(25_000_000);
    for (const wrong of ['0', '101', '2.5', '10MB', '-1']) {
      expect(() => limit(wrong)).toThrow('SCORM_MAX_DATA_MB');
    }
  });

  it('needs the web app’s address, to say who may show content', () => {
    expect(() => contentSettings({ ...ENV, LMS_WEB_URL: undefined })).toThrow('LMS_WEB_URL');
  });

  it.each([
    ['LMS_WEB_URL', 'https://content.example.test'],
    ['LMS_PUBLIC_URL', 'https://content.example.test/api'],
    ['OIDC_ISSUER', 'http://content.example.test:8080/realms/lms'],
    ['LMS_WEB_URL', 'https://lms.content.example.test'],
    ['LMS_WEB_URL', 'https://example.test'],
  ])(
    'is refused on the host of %s, above it and below it, whatever the port: cookies reach there',
    (name, url) => {
      expect(() => contentSettings({ ...ENV, [name]: url })).toThrow(name);
    },
  );

  it.each([
    'ftp://content.example.test',
    'https://content.example.test/path',
    'content',
    'https://a:b@c.test',
    'https://a.*.example.test',
  ])('is refused when it is not an origin: %s', (value) => {
    expect(() => contentSettings({ ...ENV, SCORM_CONTENT_ORIGIN: value })).toThrow(
      'SCORM_CONTENT_ORIGIN',
    );
  });
});

describe('a content origin on this computer', () => {
  const local = (content: string, web: string) => () =>
    contentSettings({ SCORM_CONTENT_ORIGIN: content, LMS_WEB_URL: web });

  it.each([
    ['http://127.0.0.1:4000', 'http://localhost:3000'],
    ['http://content.localhost:4000', 'http://127.0.0.1:3000'],
    ['http://[::1]:4000', 'http://localhost:3000'],
  ])('is fine while the web app is there too: %s for %s', (content, web) => {
    expect(local(content, web)()?.origin).toBe(content);
  });

  it.each([
    'http://127.0.0.1:4000',
    'http://127.1.2.3:4000',
    'http://localhost:4000',
    'http://*.localhost:4000',
    'http://[::1]:4000',
  ])('is refused once the web app has an address of its own: %s', (content) => {
    expect(local(content, 'https://lms.example.org')).toThrow('still a local address');
  });
});

describe('a host name for each package', () => {
  const ID = '2d0f8c2f-8c77-4f2f-9f77-2f2f7f0f8c03';
  const each = { ...ENV, SCORM_CONTENT_ORIGIN: 'https://*.content.example.test:8443' };
  const settings = contentSettings(each);
  if (!settings) {
    throw new Error('the settings were refused');
  }

  it('is made from the package’s id, in place of the star', () => {
    expect(originFor(settings, ID)).toBe(`https://${ID}.content.example.test:8443`);
    const one = contentSettings(ENV);
    expect(one && originFor(one, ID)).toBe('https://content.example.test');
  });

  it.each([
    [`${ID}.content.example.test`, true],
    ['content.example.test', false],
    ['www.content.example.test', false],
    [`${ID}.example.test`, false],
    [`a.${ID}.content.example.test`, false],
    [`${ID}.content.example.test.evil.test`, false],
    ['*.content.example.test', false],
  ])('is content’s when the name is a package’s: %s %s', (host, expected) => {
    expect(servesContent(settings, host)).toBe(expected);
    expect(packageOf(settings, host)).toBe(expected ? ID : undefined);
  });

  it('is refused around the LMS’s own name', () => {
    const inside = { ...each, LMS_WEB_URL: 'https://lms.content.example.test' };
    expect(() => contentSettings(inside)).toThrow('LMS_WEB_URL');
  });
});
