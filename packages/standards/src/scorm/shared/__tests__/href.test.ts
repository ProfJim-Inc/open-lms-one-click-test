import { describe, expect, it } from 'vitest';
import { resolvePackageHref, withParameters } from '../href.js';

function resolved(bases: string[], href: string): string {
  const result = resolvePackageHref(bases, href);
  if (!result.ok) {
    throw new Error(`expected a safe href, got ${result.reason}`);
  }
  return result.href;
}

function refused(bases: string[], href: string): string {
  const result = resolvePackageHref(bases, href);
  if (result.ok) {
    throw new Error(`expected ${href} to be refused, got ${result.href}`);
  }
  return result.reason;
}

describe('resolvePackageHref', () => {
  it('returns a plain relative href unchanged', () => {
    expect(resolved([], 'index.html')).toBe('index.html');
    expect(resolved([], 'content/unit 1/start page.html')).toBe('content/unit 1/start page.html');
  });

  it('prefixes the xml:base values in order: manifest, resources, resource', () => {
    expect(resolved(['course/', 'content/', 'welcome/'], 'index.html')).toBe(
      'course/content/welcome/index.html',
    );
  });

  it('resolves a base that does not end in a slash by XML Base rules: its last segment is replaced', () => {
    expect(resolved(['lessons/current.html'], 'start.html')).toBe('lessons/start.html');
    expect(resolved(['pre-'], 'index.html')).toBe('index.html');
    expect(resolved(['a/b/', 'c'], 'd.html')).toBe('a/b/d.html');
    expect(resolved(['a/b/x.html', '../c/'], 'd.html')).toBe('a/c/d.html');
    expect(resolved(['a/', '', 'b/'], 'c.html')).toBe('a/b/c.html');
  });

  it('does not carry the query or fragment of a base into the result', () => {
    expect(resolved(['a/b.html?x=1#top'], 'c.html?y=2')).toBe('a/c.html?y=2');
  });

  it('refuses an href with no path of its own, whatever the base', () => {
    expect(refused(['lesson/'], '')).toBe('empty');
    expect(refused(['lesson/'], '   ')).toBe('empty');
    expect(refused(['lesson/'], '?x=1')).toBe('empty');
    expect(refused(['lesson/page.html'], '#top')).toBe('empty');
  });

  it.each([
    ['./javascript:alert(document.domain)'],
    ['x/../http://example.org/login.html'],
    ['./data:text/html,hello'],
    ['./C:/Windows/win.ini'],
    ['a/./b/../../vbscript:x'],
    ['folder/name:stream.html'],
    ['./javascript%3Aalert(1)'],
    ['a/b%3ac'],
  ])('refuses %s: a colon in the path can turn into a scheme or a drive', (href) => {
    expect(refused([], href)).toBe('colon-in-path');
  });

  it('refuses a colon that a base moves to the front of the path', () => {
    expect(refused(['./'], 'javascript:alert(1)')).toBe('external');
    expect(refused(['x/../'], 'javascript:alert(1)')).toBe('external');
  });

  it('allows a colon in the query string and fragment', () => {
    expect(resolved([], 'index.html?time=10:30#a:b')).toBe('index.html?time=10:30#a:b');
  });

  it('judges the href and every base on their own, not only the joined text', () => {
    expect(refused(['content/'], 'http://example.org/x.html')).toBe('web-address');
    expect(refused(['content/'], '//example.org/x.html')).toBe('web-address');
    expect(refused(['content/'], '/etc/passwd')).toBe('absolute-path');
    expect(refused(['content'], '/index.html')).toBe('absolute-path');
    expect(refused(['course/', '/var/www/'], 'index.html')).toBe('absolute-path');
    expect(refused(['course/', 'https://example.org/'], 'index.html')).toBe('web-address');
    // A web address is reported only when nothing worse is wrong.
    expect(refused(['https://example.org/'], 'javascript:alert(1)')).toBe('external');
    expect(refused(['https://example.org/'], '/etc/passwd')).toBe('absolute-path');
    expect(refused(['course/', '', 'mailto:'], 'x')).toBe('external');
  });

  it('refuses a path longer than 2000 characters, so many files cannot each repeat a huge base', () => {
    expect(resolved(['a'.repeat(1990) + '/'], 'i.html')).toHaveLength(1997);
    expect(refused(['a'.repeat(1000) + '/', 'b'.repeat(1000) + '/'], 'index.html')).toBe(
      'too-long',
    );
    expect(refused([], 'a'.repeat(2001))).toBe('too-long');
  });

  it('keeps the query string and fragment', () => {
    expect(resolved(['a/'], 'index.html?x=1&y=2#top')).toBe('a/index.html?x=1&y=2#top');
    expect(resolved([], 'index.html#top')).toBe('index.html#top');
  });

  it('does not treat dots or slashes in the query or fragment as path', () => {
    expect(resolved([], 'index.html?next=../x/y#../z')).toBe('index.html?next=../x/y#../z');
  });

  it('normalises dot segments and repeated slashes that stay inside the package', () => {
    expect(resolved([], './index.html')).toBe('index.html');
    expect(resolved([], 'a/./b//c.html')).toBe('a/b/c.html');
    expect(resolved(['content/lessons/'], '../shared/player.html')).toBe(
      'content/shared/player.html',
    );
  });

  it('keeps percent-encoded characters that are not separators or dots', () => {
    expect(resolved([], 'my%20course/caf%C3%A9.html')).toBe('my%20course/caf%C3%A9.html');
    expect(resolved([], '100%25.html')).toBe('100%25.html');
  });

  it('trims surrounding white space', () => {
    expect(resolved([' content/ '], '  index.html\n')).toBe('content/index.html');
  });

  it.each([
    ['http://example.org/index.html'],
    ['https://example.org/index.html'],
    ['HTTPS://EXAMPLE.ORG/'],
    ['//example.org/index.html'],
  ])('refuses %s as a web address', (href) => {
    expect(refused([], href)).toBe('web-address');
  });

  it.each([
    ['javascript:alert(1)'],
    ['http:example.org/index.html'],
    ['data:text/html,<script>1</script>'],
    ['file:///etc/passwd'],
    ['ftp://example.org/a'],
    ['mailto:someone@example.org'],
    ['C:/Windows/system.ini'],
    ['vbscript:x'],
  ])('refuses %s as external', (href) => {
    expect(refused([], href)).toBe('external');
  });

  it('refuses an xml:base on the web', () => {
    expect(refused(['http://example.org/'], 'index.html')).toBe('web-address');
    expect(refused(['//example.org/'], 'index.html')).toBe('web-address');
  });

  it('refuses a path that starts at the server root', () => {
    expect(refused([], '/index.html')).toBe('absolute-path');
    expect(refused(['/var/www/'], 'index.html')).toBe('absolute-path');
  });

  it.each([['pics\\photo.jpg'], ['..\\..\\secret.txt'], ['\\\\server\\share\\x.html'], ['a/b\\c']])(
    'refuses the backslash in %s',
    (href) => {
      expect(refused([], href)).toBe('backslash');
    },
  );

  it.each([
    ['../index.html'],
    ['a/../../index.html'],
    ['a/b/../../../index.html'],
    ['..'],
    ['./../x'],
  ])('refuses %s because it leaves the package', (href) => {
    expect(refused([], href)).toBe('escapes-package');
  });

  it.each([
    ['.. /secret.txt'],
    ['a/.. /.. /x'],
    ['.../x.html'],
    ['a/. ./b'],
    ['..%20/x'],
    ['%2e%2e%20/x'],
    ['x/ /y'],
  ])(
    'refuses %s: a segment of only dots and spaces can act as a parent directory on some file systems',
    (href) => {
      expect(refused([], href)).toBe('escapes-package');
    },
  );

  it('refuses a segment that is still percent-encoded after one decoding, however deep', () => {
    expect(refused([], '%25252e%25252e/x')).toBe('encoded-traversal');
    expect(refused([], 'a/%252541.html')).toBe('encoded-traversal');
    expect(refused([], 'a/%2541.html')).toBe('encoded-traversal');
  });

  it('still accepts names that merely contain dots and spaces', () => {
    expect(resolved([], 'unit 1/.hidden/v1.2 final.html')).toBe('unit 1/.hidden/v1.2 final.html');
    expect(resolved([], 'a..b/c ..html')).toBe('a..b/c ..html');
  });

  it('refuses a base that climbs out even when the href climbs back in', () => {
    expect(refused(['../'], 'course/index.html')).toBe('escapes-package');
  });

  it.each([
    ['%2e%2e/index.html'],
    ['%2E%2E/%2E%2E/index.html'],
    ['.%2e/index.html'],
    ['%2e./index.html'],
    ['a/%2e%2e/%2e%2e/index.html'],
    ['..%2findex.html'],
    ['..%2Findex.html'],
    ['a%2f..%2f..%2fb.html'],
    ['..%5cindex.html'],
    ['a%5Cb.html'],
    ['%252e%252e/index.html'],
    ['%252e%252e%252findex.html'],
    ['%2e/index.html'],
    ['a/%00/b.html'],
    ['a%0d%0ab.html'],
  ])('refuses the encoded traversal %s', (href) => {
    expect(refused([], href)).toBe('encoded-traversal');
  });

  it.each([['%zz/index.html'], ['%'], ['a%2'], ['%E0%A4%A/x.html'], ['%ff.html']])(
    'refuses the malformed percent-encoding in %s',
    (href) => {
      expect(refused([], href)).toBe('bad-encoding');
    },
  );

  it.each([['a\u0000b.html'], ['java\tscript:alert(1)'], ['a\nb.html'], ['a\u007fb.html']])(
    'refuses a control character in the href',
    (href) => {
      expect(refused([], href)).toBe('control-character');
    },
  );

  it.each([[''], ['   '], ['./'], ['a/..'], ['?x=1'], ['#top']])(
    'refuses %j because it names no file',
    (href) => {
      expect(refused([], href)).toBe('empty');
    },
  );
});

describe('withParameters', () => {
  it('returns the href unchanged when there are no parameters', () => {
    expect(withParameters('index.html', null)).toBe('index.html');
    expect(withParameters('index.html', '')).toBe('index.html');
    expect(withParameters('index.html', '   ')).toBe('index.html');
    expect(withParameters('index.html', '?')).toBe('index.html');
  });

  it('adds a query string to an href that has none', () => {
    expect(withParameters('index.html', 'a=1&b=2')).toBe('index.html?a=1&b=2');
  });

  it('drops leading question marks and ampersands from the parameters', () => {
    expect(withParameters('index.html', '?a=1')).toBe('index.html?a=1');
    expect(withParameters('index.html', '&a=1')).toBe('index.html?a=1');
    expect(withParameters('index.html', '?&?a=1')).toBe('index.html?a=1');
  });

  it('joins with an ampersand when the href already has a query string', () => {
    expect(withParameters('index.html?start=lobby', '?floor=2')).toBe(
      'index.html?start=lobby&floor=2',
    );
  });

  it('puts the query before an existing fragment', () => {
    expect(withParameters('index.html#intro', 'a=1')).toBe('index.html?a=1#intro');
    expect(withParameters('index.html?x=1#intro', 'a=1')).toBe('index.html?x=1&a=1#intro');
  });

  // The 2004 parameters algorithm as ADL's sample run-time applies it (LaunchData.getLaunchLine):
  // a fragment-only parameter is added unless the href already has a fragment.
  it('appends a fragment parameter unless the href already has a fragment', () => {
    expect(withParameters('index.html', '#part2')).toBe('index.html#part2');
    expect(withParameters('index.html#intro', '#part2')).toBe('index.html#intro');
    expect(withParameters('index.html?x=1', '#part2')).toBe('index.html?x=1#part2');
  });

  it('keeps a fragment that follows the query in the parameters', () => {
    expect(withParameters('index.html', 'a=1#part2')).toBe('index.html?a=1#part2');
    expect(withParameters('index.html#intro', 'a=1#part2')).toBe('index.html?a=1#intro');
  });
});
