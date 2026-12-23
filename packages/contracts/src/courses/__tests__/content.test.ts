import { describe, expect, it } from 'vitest';
import { ContentUrl, CourseContentInput, MAX_URL_LENGTH } from '../content.js';

const accepted = (value: unknown) => ContentUrl.safeParse(value);

describe('a course address', () => {
  it.each(['https://example.test/watch?v=1', 'http://intranet.example.test:8080/page#top'])(
    'accepts %s',
    (url) => {
      expect(accepted(url).success).toBe(true);
    },
  );

  it.each([
    ['a script', 'javascript:alert(1)'],
    ['a script hidden behind a tab', 'java\tscript:alert(1)'],
    ['a script in capitals', 'JAVASCRIPT:alert(1)'],
    ['inline data', 'data:text/html,<script>alert(1)</script>'],
    ['a file on the machine', 'file:///etc/passwd'],
    ['another scheme', 'ftp://example.test/a'],
    ['a blob', 'blob:https://example.test/1'],
    ['a name and password', 'https://ada:secret@example.test/'],
    ['a name alone', 'https://ada@example.test/'],
    ['no scheme', 'example.test/page'],
    ['a path alone', '/courses/1'],
    ['a scheme-relative address', '//example.test/page'],
    ['no host', 'https://'],
    ['nothing', ''],
    ['a number', 42],
  ])('refuses %s', (_, url) => {
    expect(accepted(url).success).toBe(false);
  });

  it('refuses one longer than the limit', () => {
    expect(accepted(`https://example.test/${'a'.repeat(MAX_URL_LENGTH)}`).success).toBe(false);
  });

  it('refuses one that grows past the limit when written out in full', () => {
    const spaces = ' '.repeat(Math.floor(MAX_URL_LENGTH / 2));
    expect(accepted(`https://example.test/${spaces}a`).success).toBe(false);
  });

  // What is stored is what the parser understood, so a browser cannot read it another way later.
  it.each([
    ['  https://example.test/a  ', 'https://example.test/a'],
    ['HTTPS://Example.TEST/a', 'https://example.test/a'],
    ['https:\\\\example.test\\a', 'https://example.test/a'],
    ['https://example.test', 'https://example.test/'],
  ])('stores %j as %s', (given, stored) => {
    expect(ContentUrl.parse(given)).toBe(stored);
  });
});

describe('course content', () => {
  const url = 'https://example.test/a';

  it('completes a link when the learner confirms, unless the author says otherwise', () => {
    expect(CourseContentInput.parse({ kind: 'link', url })).toEqual({
      kind: 'link',
      url,
      completionRule: 'on_confirm',
    });
  });

  it('completes a video at 90 percent watched, unless the author says otherwise', () => {
    expect(CourseContentInput.parse({ kind: 'video', url })).toEqual({
      kind: 'video',
      url,
      durationSeconds: null,
      completionPercent: 90,
    });
  });

  it.each([
    ['a kind that only an upload gives a course', { kind: 'scorm', url }],
    ['a link with a duration', { kind: 'link', url, durationSeconds: 60 }],
    ['a link completed by watching', { kind: 'link', url, completionRule: 'watched_share' }],
    ['a video completed by opening', { kind: 'video', url, completionRule: 'on_open' }],
    ['a watched share of 0', { kind: 'video', url, completionPercent: 0 }],
    ['a watched share of 101', { kind: 'video', url, completionPercent: 101 }],
    ['a watched share with a fraction', { kind: 'video', url, completionPercent: 89.5 }],
    ['a duration of 0', { kind: 'video', url, durationSeconds: 0 }],
    ['a duration over a day', { kind: 'video', url, durationSeconds: 86_401 }],
    ['a duration with a fraction', { kind: 'video', url, durationSeconds: 1.5 }],
    ['a field it does not know', { kind: 'link', url, autoplay: true }],
  ])('refuses %s', (_, content) => {
    expect(CourseContentInput.safeParse(content).success).toBe(false);
  });
});
