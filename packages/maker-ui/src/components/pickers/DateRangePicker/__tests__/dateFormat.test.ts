import { describe, expect, it } from 'vitest';
import {
  dayLabel,
  dayNumber,
  formatRange,
  monthTitle,
  normalizeRangeText,
  weekdayHeaders,
} from '../dateFormat';
import { defaultDateRangeLabels as labels } from '../dateRangeLabels';

describe('monthTitle', () => {
  it.each([
    ['en-GB', 'November 2026'],
    ['es', 'noviembre de 2026'],
  ])('%s → %s', (locale, title) => {
    expect(monthTitle('2026-11-18', locale)).toBe(title);
  });
});

describe('weekdayHeaders', () => {
  it('starts on Monday or Sunday', () => {
    expect(weekdayHeaders('en-GB', 1).map((d) => d.short)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    expect(weekdayHeaders('en-GB', 0)[0]).toEqual({ short: 'Sun', long: 'Sunday' });
    expect(weekdayHeaders('en-GB', 6)[0]?.long).toBe('Saturday');
  });

  it('translates names', () => {
    expect(weekdayHeaders('es', 1)[0]?.long).toBe('lunes');
  });
});

describe('day text', () => {
  it('names a day in full and as a number', () => {
    expect(dayLabel('2026-11-01', 'en-GB')).toBe('Sunday, 1 November 2026');
    expect(dayNumber('2026-11-01', 'en-GB')).toBe('1');
  });
});

describe('non-Gregorian locales', () => {
  it('keeps Gregorian months and days so labels match the grid', () => {
    const islamic = 'en-US-u-ca-islamic';
    expect(monthTitle('2026-11-18', islamic)).toBe('November 2026');
    expect(dayNumber('2026-11-01', islamic)).toBe('1');
    expect(dayLabel('2026-11-01', islamic)).toBe('Sunday, November 1, 2026');
  });
});

describe('formatRange', () => {
  it.each([
    ['2026-11-01', '2026-11-30', 'en-GB', '1–30 Nov 2026'],
    ['2026-11-18', '2026-11-18', 'en-GB', '18 Nov 2026'],
    ['2026-12-28', '2027-01-03', 'en-GB', '28 Dec 2026 – 3 Jan 2027'],
    ['2026-11-01', '2026-11-30', 'en-US', 'Nov 1 – 30, 2026'],
  ])('%s – %s in %s', (start, end, locale, text) => {
    expect(formatRange({ start, end }, locale)).toBe(text);
  });

  const THIN = ' ';
  const DASH = '–';
  it.each([
    [`21${THIN}${DASH}${THIN}27 Nov 2026`, `21${DASH}27 Nov 2026`],
    [`21${DASH}27 Nov 2026`, `21${DASH}27 Nov 2026`],
    [`28 Dec 2026${DASH} 3 Jan 2027`, `28 Dec 2026 ${DASH} 3 Jan 2027`],
    ['18 Nov 2026', '18 Nov 2026'],
  ])('reads %j the same on every ICU build', (icu, text) => {
    // Node and browsers pad the dash differently; server and client text must match for hydration.
    expect(normalizeRangeText(icu)).toBe(text);
  });
});

describe('default labels', () => {
  it('summarises a range with its day count', () => {
    const range = { start: '2026-11-01', end: '2026-11-30' };
    expect(labels.summary(range, 'en-GB')).toBe('1–30 Nov 2026 · 30 days');
    expect(labels.summary({ start: '2026-11-18', end: '2026-11-18' }, 'en-GB')).toBe(
      '18 Nov 2026 · 1 day',
    );
  });
});
