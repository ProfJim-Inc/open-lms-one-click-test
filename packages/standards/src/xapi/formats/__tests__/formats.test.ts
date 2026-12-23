import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration } from '../duration.js';
import { isMailtoIri, isMediaType, isSha1Hex, isSha2Hex, isUuid } from '../identifiers.js';
import { isIri, isUri, isWebUrl } from '../iri.js';
import { isLanguageTag } from '../language-tag.js';
import { formatTimestamp, parseTimestamp } from '../timestamp.js';

describe('isIri (xAPI Data 2.2, 4.3)', () => {
  it('accepts absolute IRIs of any scheme, with characters outside ASCII', () => {
    for (const iri of [
      'http://example.com/activities/a',
      'https://example.com/a?b=c#d',
      'urn:uuid:7b0b7c0a-3c9c-4d34-9a4f-0e4a6e3e0f11',
      'tag:example.com,2026:x',
      'http://example.com/caf%C3%A9',
      'http://example.com/café',
    ]) {
      expect(isIri(iri), iri).toBe(true);
    }
  });

  it('rejects an IRI without a scheme, including the empty string (Data 2.2)', () => {
    for (const iri of ['', 'example.com/a', '/a/b', '#fragment', '1http://x', 'http:']) {
      expect(isIri(iri), iri).toBe(false);
    }
  });

  it('rejects white space, control characters and characters RFC 3987 refuses', () => {
    for (const iri of [
      'http://a/b c',
      'http://a/<b>',
      'http://a/"b"',
      `http://a/${'\u0001'}`,
      'http://a/{b}',
      'http://a/b\\c',
    ]) {
      expect(isIri(iri), iri).toBe(false);
    }
  });

  it('rejects a percent sign that does not start an escape', () => {
    expect(isIri('http://a/100%')).toBe(false);
    expect(isIri('http://a/%zz')).toBe(false);
  });

  it('isUri takes ASCII only; isWebUrl takes http and https with a host', () => {
    expect(isUri('http://example.com/café')).toBe(false);
    expect(isUri('https://openid.example.com/u')).toBe(true);
    expect(isWebUrl('https://lrs.example.com/xapi/')).toBe(true);
    expect(isWebUrl('ftp://example.com/')).toBe(false);
    expect(isWebUrl('https:///path')).toBe(false);
    expect(isWebUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('isUuid (xAPI Data 2.4.1, 4.4)', () => {
  it('accepts the standard string form in either case, any version and variant (4.4 only recommends variant 2)', () => {
    expect(isUuid('fd41c918-b88b-4b20-a0a5-a4c32391aaa0')).toBe(true);
    expect(isUuid('FD41C918-B88B-4B20-A0A5-A4C32391AAA0')).toBe(true);
    expect(isUuid('017f22e2-79b0-7cc3-98c4-dc0c0c07398f')).toBe(true);
    expect(isUuid('fd41c918-b88b-4b20-c0a5-a4c32391aaa0')).toBe(true);
    expect(isUuid('00000000-0000-0000-0000-000000000000')).toBe(true);
  });

  it('rejects any other form (4.4: MUST be in the standard string form)', () => {
    for (const uuid of [
      '',
      'fd41c918b88b4b20a0a5a4c32391aaa0',
      '{fd41c918-b88b-4b20-a0a5-a4c32391aaa0}',
      'urn:uuid:fd41c918-b88b-4b20-a0a5-a4c32391aaa0',
      'fd41c918-b88b-4b20-a0a5-a4c32391aaa',
      'gd41c918-b88b-4b20-a0a5-a4c32391aaa0',
      'fd41c918-b88b-4b20-a0a5-a4c32391aaa0 ',
    ]) {
      expect(isUuid(uuid), uuid).toBe(false);
    }
  });
});

describe('agent identifiers and attachment formats', () => {
  it('mbox is "mailto:" and one address (Data 2.4.2.3)', () => {
    expect(isMailtoIri('mailto:learner@example.com')).toBe(true);
    for (const mbox of [
      'learner@example.com',
      'mailto:',
      'mailto:learner',
      'MAILTO:learner@example.com',
      'mailto:a@b?subject=x',
      'mailto:a b@c',
    ]) {
      expect(isMailtoIri(mbox), mbox).toBe(false);
    }
  });

  it('mbox_sha1sum is forty hex digits (Data 2.4.2.3)', () => {
    expect(isSha1Hex('a'.repeat(40))).toBe(true);
    expect(isSha1Hex('A'.repeat(40))).toBe(true);
    expect(isSha1Hex('a'.repeat(39))).toBe(false);
    expect(isSha1Hex('g'.repeat(40))).toBe(false);
  });

  it('sha2 is the hex of a SHA-2 digest (Data 2.4.11)', () => {
    for (const length of [56, 64, 96, 128]) {
      expect(isSha2Hex('0'.repeat(length))).toBe(true);
    }
    expect(isSha2Hex('0'.repeat(63))).toBe(false);
  });

  it('contentType is a media type (Data 2.4.11)', () => {
    expect(isMediaType('application/pdf')).toBe(true);
    expect(isMediaType('text/plain; charset=utf-8')).toBe(true);
    expect(isMediaType('pdf')).toBe(false);
    expect(isMediaType('/pdf')).toBe(false);
  });
});

describe('isLanguageTag (RFC 5646 2.1, xAPI Data 2.2)', () => {
  it('accepts well-formed tags of every shape', () => {
    for (const tag of [
      'en',
      'en-US',
      'EN-us',
      'zh-Hant-TW',
      'sr-Latn-RS',
      'es-419',
      'de-CH-1996',
      'sl-rozaj-biske',
      'zh-yue-HK',
      'en-a-bbb-x-ccc',
      'x-private',
      'i-klingon',
      'zh-min-nan',
      'und',
    ]) {
      expect(isLanguageTag(tag), tag).toBe(true);
    }
  });

  it('rejects tags whose subtag lengths do not fit the grammar', () => {
    for (const tag of [
      '',
      'e',
      'englishlanguage',
      'en--US',
      'en-',
      '-en',
      'en-US-x',
      'en-a',
      'en-a-x-y',
      'en_US',
      'x',
      'a'.repeat(300),
      `en${'-abcdefgh'.repeat(29)}`,
      '12-US',
      'en-x-a_b',
      'x-abcdefghi',
    ]) {
      expect(isLanguageTag(tag), tag).toBe(false);
    }
  });
});

describe('parseTimestamp (xAPI Data 4.5)', () => {
  it('reads extended and basic ISO 8601 date and time, with or without a zone', () => {
    expect(parseTimestamp('2026-12-21T10:00:00Z')?.epochMs).toBe(Date.UTC(2026, 11, 21, 10));
    expect(parseTimestamp('2026-12-21T10:00:00.123+02:00')?.epochMs).toBe(
      Date.UTC(2026, 11, 21, 8, 0, 0, 123),
    );
    expect(parseTimestamp('20261221T100000Z')?.epochMs).toBe(Date.UTC(2026, 11, 21, 10));
    expect(parseTimestamp('2026-12-21T10:00Z')?.epochMs).toBe(Date.UTC(2026, 11, 21, 10));
    expect(parseTimestamp('2026-12-21T10:00:00,5-0130')?.epochMs).toBe(
      Date.UTC(2026, 11, 21, 11, 30, 0, 500),
    );
  });

  it('reports the zone: none, UTC or the negative zero of RFC 3339 4.3', () => {
    expect(parseTimestamp('2026-12-21T10:00:00')).toMatchObject({ hasZone: false, isUtc: false });
    expect(parseTimestamp('2026-12-21T10:00:00Z')).toMatchObject({ hasZone: true, isUtc: true });
    expect(parseTimestamp('2026-12-21T10:00:00+00:00')).toMatchObject({ isUtc: true });
    expect(parseTimestamp('2026-12-21T10:00:00-00:00')).toMatchObject({
      isUtc: false,
      negativeZero: true,
    });
    expect(parseTimestamp('2026-12-21T10:00:00+01:00')).toMatchObject({ isUtc: false });
  });

  it('keeps milliseconds and drops finer digits', () => {
    expect(parseTimestamp('2026-12-21T10:00:00.1234567Z')?.epochMs).toBe(
      Date.UTC(2026, 11, 21, 10, 0, 0, 123),
    );
  });

  it('rejects dates and times that do not exist or are not ISO 8601', () => {
    for (const text of [
      '',
      '2026-12-21',
      '2026-12-21 10:00:00Z',
      '2026-13-01T00:00:00Z',
      '2026-02-29T00:00:00Z',
      '2026-04-31T00:00:00Z',
      '2026-12-21T24:00:00Z',
      '2026-12-21T10:60:00Z',
      '2026-12-21T10:00:61Z',
      '2026-12-21T10:00:00+25:00',
      '2026-12-21T10:00:00+01:60',
      '2026-12-21T10:00:00.Z',
      'Mon, 21 Dec 2026 10:00:00 GMT',
      '1766311200000',
    ]) {
      expect(parseTimestamp(text), text).toBeUndefined();
    }
    expect(parseTimestamp('2028-02-29T00:00:00Z')).toBeDefined();
  });

  it('writes UTC with milliseconds', () => {
    expect(formatTimestamp(Date.UTC(2026, 11, 21, 10))).toBe('2026-12-21T10:00:00.000Z');
  });
});

describe('parseDuration (xAPI Data 4.6, ISO 8601:2004 4.4.3.2)', () => {
  it('reads every component in seconds', () => {
    expect(parseDuration('PT4H35M59.14S')).toBeCloseTo(16_559.14);
    expect(parseDuration('PT16559.14S')).toBeCloseTo(16_559.14);
    expect(parseDuration('P1D')).toBe(86_400);
    expect(parseDuration('P4W')).toBe(4 * 604_800);
    expect(parseDuration('P1M')).toBe(2_628_000);
    expect(parseDuration('PT1M')).toBe(60);
    expect(parseDuration('P3Y1M29DT4H35M59.14S')).toBeGreaterThan(3 * 31_536_000);
    expect(parseDuration('PT0,5S')).toBe(0.5);
    expect(parseDuration('PT1.5H')).toBe(5400);
  });

  it('accepts more precision than hundredths of a second (4.6: SHOULD NOT reject)', () => {
    expect(parseDuration('PT1.123456S')).toBeCloseTo(1.123456);
  });

  it('rejects what 4.4.3.2 does not allow, and the alternative format 4.4.3.3', () => {
    for (const text of [
      '',
      'P',
      'PT',
      'P1DT',
      'T1H',
      'PT1H30',
      'P4W1D',
      'PT1.5H30M',
      'PT30M1H',
      'P1D1D',
      'PT1S1S',
      'P0003-01-29T04:35:59',
      'PT-1S',
      'pt1s',
      'p1D',
      'X1D',
      'PT1HT1M',
      '1H',
      `P${'9'.repeat(400)}Y`,
    ]) {
      expect(parseDuration(text), text).toBeUndefined();
    }
  });

  it('writes seconds with at most hundredths', () => {
    expect(formatDuration(0)).toBe('PT0S');
    expect(formatDuration(65)).toBe('PT65S');
    expect(formatDuration(1.006)).toBe('PT1.01S');
    expect(formatDuration(1.5)).toBe('PT1.50S');
  });
});
