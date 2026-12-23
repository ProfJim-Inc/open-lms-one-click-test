import { describe, expect, it, vi } from 'vitest';
import {
  isIdentifier,
  isLanguage,
  isReal,
  isRealInRange,
  isTimestamp,
  splitLocalized,
} from '../datatypes.js';

describe('real(10,7), RTE 4.1.1.7', () => {
  it.each(['0', '1', '-1', '0.5', '-0.25', '100', '3.14159', '007', '1.', '.5', '-.5', '+1'])(
    'accepts %s',
    (value) => {
      expect(isReal(value)).toBe(true);
    },
  );

  // What String() gives for a very small or very large number, which content passes on as is.
  it.each(['1e5', '1E5', '5.5e-17', '1.5e+3', '-2e-7', '.5e1'])(
    'accepts the exponent form %s',
    (value) => {
      expect(isReal(value)).toBe(true);
    },
  );

  it('accepts 50 characters and refuses more, however the number reads', () => {
    expect(isReal('1'.repeat(50))).toBe(true);
    expect(isReal('1'.repeat(51))).toBe(false);
    expect(isReal(`0.${'0'.repeat(60)}`)).toBe(false);
  });

  it('refuses a long run of digits without trying to match it', () => {
    const match = vi.spyOn(RegExp.prototype, 'test');
    const real = isReal(`${'1'.repeat(200_000)}x`);
    const calls = match.mock.calls.length;
    match.mockRestore();
    expect([real, calls]).toEqual([false, 0]);
  });

  it.each([
    ['empty', ''],
    ['a word', 'abc'],
    ['an exponent with no digits', '1e'],
    ['an exponent with no number', 'e5'],
    ['a fraction in the exponent', '1e5.5'],
    ['an exponent too large for a number', '1e400'],
    ['two points', '1.2.3'],
    ['a lone point', '.'],
    ['a lone sign', '-'],
    ['spaces', ' 1'],
    ['a comma', '1,5'],
    ['infinity', 'Infinity'],
    ['not a number', 'NaN'],
    ['hexadecimal', '0x10'],
    ['more digits than a number can hold', '1'.repeat(400)],
  ])('refuses %s', (_label, value) => {
    expect(isReal(value)).toBe(false);
  });

  it('checks a range with both ends included', () => {
    expect(isRealInRange('0', 0, 1)).toBe(true);
    expect(isRealInRange('1', 0, 1)).toBe(true);
    expect(isRealInRange('1.0000001', 0, 1)).toBe(false);
    expect(isRealInRange('-0.0000001', 0, 1)).toBe(false);
    expect(isRealInRange('-1', -1, 1)).toBe(true);
    expect(isRealInRange('abc', -1, 1)).toBe(false);
  });
});

describe('time(second,10,0), RTE 4.1.1.7', () => {
  it.each([
    '2009',
    '2009-07',
    '2009-07-25',
    '2009-07-25T03',
    '2009-07-25T03:00',
    '2009-07-25T03:00:00',
    '2009-07-25T03:30:35.5',
    '2009-07-25T03:30:35.55',
    '2009-07-25T03:30:35.5Z',
    '2009-07-25T03:30:35.5+05',
    '2009-07-25T03:30:35.5-05:30',
    '2009-07-25T03:30:35Z',
    '2009-07-25T03:30:35+05:00',
    '1970-01-01T00:00:00',
    '2038-01-19T03:14:07',
    '2024-02-29',
  ])('accepts %s', (value) => {
    expect(isTimestamp(value)).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['a year before 1970', '1969-12-31'],
    ['a year after 2038', '2039-01-01'],
    ['month 13', '2009-13-01'],
    ['month 0', '2009-00-01'],
    ['day 32', '2009-01-32'],
    ['30 February', '2009-02-30'],
    ['29 February in a common year', '2023-02-29'],
    ['hour 24', '2009-07-25T24:00:00'],
    ['minute 60', '2009-07-25T03:60:00'],
    ['second 60', '2009-07-25T03:00:60'],
    ['three decimals', '2009-07-25T03:00:00.555'],
    ['a one digit month', '2009-7-25'],
    ['a space for T', '2009-07-25 03:00:00'],
    ['a zone without seconds', '2009-07-25T03:00Z'],
    ['a zone hour above 23', '2009-07-25T03:00:00+24'],
    ['a zone minute above 59', '2009-07-25T03:00:00+05:60'],
    ['a trailing T', '2009-07-25T'],
    ['a two digit year', '09-07-25'],
    ['a SCORM 1.2 time', '03:00:00'],
    ['text after the value', '2009-07-25T03:00:00Zx'],
  ])('refuses %s', (_label, value) => {
    expect(isTimestamp(value)).toBe(false);
  });
});

describe('language_type, RTE 4.1.1.7', () => {
  it.each(['en', 'EN', 'fr-CA', 'en-GB', 'deu', 'i-klingon', 'x-custom', 'zh-Hant', 'sr-Latn-RS'])(
    'accepts %s',
    (value) => {
      expect(isLanguage(value)).toBe(true);
    },
  );

  it.each([
    ['empty', ''],
    ['one letter', 'e'],
    ['four letters', 'engl'],
    ['digits in the language', 'e1'],
    ['an empty subcode', 'en-'],
    ['a one letter subcode', 'en-a'],
    ['a subcode over eight characters', 'en-abcdefghi'],
    ['an underscore', 'en_GB'],
    ['spaces', 'en GB'],
    ['i with no subcode', 'i'],
    ['x with no subcode', 'x'],
  ])('refuses %s', (_label, value) => {
    expect(isLanguage(value)).toBe(false);
  });

  it('accepts 250 characters and refuses more (the SPM of language_type)', () => {
    const subcodes = (count: number): string => `en${'-abcdefgh'.repeat(count)}`;
    expect(isLanguage(`${subcodes(27)}-abcd`)).toBe(true);
    expect(`${subcodes(27)}-abcd`).toHaveLength(250);
    expect(isLanguage(`${subcodes(27)}-abcde`)).toBe(false);
    expect(isLanguage(subcodes(100_000))).toBe(false);
  });
});

describe('localized_string_type, RTE 4.1.1.6 and 4.1.1.7', () => {
  it('splits the language delimiter from the text', () => {
    expect(splitLocalized('{lang=fr-CA}Bonjour')).toEqual({ lang: 'fr-CA', text: 'Bonjour' });
  });

  it('has no language when there is no delimiter', () => {
    expect(splitLocalized('Hello')).toEqual({ lang: null, text: 'Hello' });
    expect(splitLocalized('')).toEqual({ lang: null, text: '' });
  });

  it('only recognises the delimiter at the very start', () => {
    expect(splitLocalized(' {lang=en}Hello')).toEqual({ lang: null, text: ' {lang=en}Hello' });
    expect(splitLocalized('Hello {lang=en}')).toEqual({ lang: null, text: 'Hello {lang=en}' });
  });

  it('refuses a delimiter whose language is not a language_type', () => {
    expect(splitLocalized('{lang=}Hello')).toBeUndefined();
    expect(splitLocalized('{lang=e}Hello')).toBeUndefined();
    expect(splitLocalized('{lang=en_GB}Hello')).toBeUndefined();
  });

  it('treats an unfinished delimiter as plain text', () => {
    expect(splitLocalized('{lang=en Hello')).toEqual({ lang: null, text: '{lang=en Hello' });
  });
});

describe('long_identifier_type and short_identifier_type, RTE 4.1.1.7', () => {
  it.each([
    'urn:ADL:interaction-id-0001',
    'obj1',
    'question_1',
    'https://example.com/objectives/1',
    'a.b-c~d',
    'q%201',
    'urn:x:a#frag',
    'pregunta_ñ',
    'réponse-1',
    '質問1',
    // RFC 3986 section 3.2.2: an IPv6 host is written in square brackets.
    'http://[::1]/objective-1',
    'https://reader@[2001:db8::7]:8080/q?x=1#part',
    '//[fe80::1]/q',
  ])('accepts %s', (value) => {
    expect(isIdentifier(value)).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['a space inside', 'my objective'],
    ['a tab', 'a\tb'],
    ['a line break', 'a\nb'],
    ['angle brackets', '<id>'],
    ['a brace', 'a{b}'],
    ['a quote', 'a"b'],
    ['a backslash', 'a\\b'],
    ['a broken percent escape', 'a%zz'],
    ['a caret', 'a^b'],
    ['a pipe', 'a|b'],
    ['square brackets', 'a[b]'],
    ['a response separator', 'a[,]b'],
    ['a no-break space', 'a\u00A0b'],
    ['a control character above ASCII', 'a\u0085b'],
    ['a line separator', 'a\u2028b'],
    ['a wide space', 'a\u3000b'],
    ['half of a character pair', 'a\uD83Db'],
    // RFC 3986 section 3: a URI has one fragment at most, and square brackets only round a host.
    ['two fragment marks', 'urn:x:a#b#c'],
    ['an empty second fragment', 'a##'],
    ['an address in brackets that is not the host', 'urn:x:[::1]'],
    ['brackets in the path', 'http://example.com/[::1]'],
    ['a host in brackets that is not an address', 'http://[g::1]/q'],
    ['a host of one colon in brackets', 'http://[:]/q'],
    ['a host with a response separator', 'http://[,]/q'],
    ['a host in brackets after a dot', 'http://[.]/q'],
    ['brackets after a double slash in the path', 'a//[::1]/q'],
    ['user information that is not a URI', 'http://a b@[::1]/q'],
    ['two at signs before the host', 'http://a@b@[::1]/q'],
    ['an IPv4 address in brackets', 'http://[1.2.3.4]/q'],
  ])('refuses %s', (_label, value) => {
    expect(isIdentifier(value)).toBe(false);
  });
});
