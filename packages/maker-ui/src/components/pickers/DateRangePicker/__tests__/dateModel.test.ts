import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  clampDate,
  dayCount,
  daysInMonth,
  endOfWeek,
  fromParts,
  isIsoDate,
  isLeapYear,
  isoParts,
  monthGrid,
  sameMonth,
  startOfWeek,
  todayIso,
  weekday,
} from '../dateModel';
import type { WeekStart } from '../dateModel';

describe('isIsoDate', () => {
  it.each([
    ['2026-11-01', true],
    ['2024-02-29', true],
    ['2023-02-29', false],
    ['2026-13-01', false],
    ['2026-11-1', false],
    ['01/11/2026', false],
    ['', false],
  ])('%s → %s', (text, ok) => {
    expect(isIsoDate(text)).toBe(ok);
  });
});

describe('isLeapYear and daysInMonth', () => {
  it.each([
    [2024, true],
    [2026, false],
    [1900, false],
    [2000, true],
    [2100, false],
  ])('%i leap: %s', (year, leap) => {
    expect(isLeapYear(year)).toBe(leap);
    expect(daysInMonth(year, 1)).toBe(leap ? 29 : 28);
  });

  it.each([
    [0, 31],
    [3, 30],
    [10, 30],
    [11, 31],
  ])('month index %i of 2026 has %i days', (month, days) => {
    expect(daysInMonth(2026, month)).toBe(days);
  });
});

describe('fromParts and isoParts', () => {
  it.each([
    [2026, 10, 1, '2026-11-01'],
    [2026, 11, 32, '2027-01-01'],
    [2026, 0, 0, '2025-12-31'],
    [2024, 1, 29, '2024-02-29'],
    [2023, 1, 29, '2023-03-01'],
  ])('(%i, %i, %i) → %s', (year, month, day, iso) => {
    expect(fromParts(year, month, day)).toBe(iso);
  });

  it('splits an ISO date into a 0-based month', () => {
    expect(isoParts('2026-11-30')).toEqual({ year: 2026, month: 10, day: 30 });
  });
});

describe('addDays', () => {
  it.each([
    ['2026-11-30', 1, '2026-12-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2026-03-01', -1, '2026-02-28'],
    ['2024-03-01', -1, '2024-02-29'],
    ['2026-11-18', -29, '2026-10-20'],
    ['2026-03-29', 1, '2026-03-30'],
    ['2026-10-25', 7, '2026-11-01'],
  ])('%s %+i → %s', (iso, n, out) => {
    expect(addDays(iso, n)).toBe(out);
  });
});

describe('addMonths', () => {
  it.each([
    ['2026-01-31', 1, '2026-02-28'],
    ['2024-01-31', 1, '2024-02-29'],
    ['2026-03-31', -1, '2026-02-28'],
    ['2026-12-15', 1, '2027-01-15'],
    ['2026-01-15', -1, '2025-12-15'],
    ['2024-02-29', 12, '2025-02-28'],
    ['2026-05-31', 1, '2026-06-30'],
  ])('%s %+i months → %s', (iso, n, out) => {
    expect(addMonths(iso, n)).toBe(out);
  });
});

describe('weekday and week edges', () => {
  it('reads 1 Nov 2026 as a Sunday', () => {
    expect(weekday('2026-11-01')).toBe(0);
  });

  it.each([
    ['2026-11-18', 1, '2026-11-16', '2026-11-22'],
    ['2026-11-18', 0, '2026-11-15', '2026-11-21'],
    ['2026-11-18', 6, '2026-11-14', '2026-11-20'],
    ['2026-11-16', 1, '2026-11-16', '2026-11-22'],
    ['2026-11-22', 1, '2026-11-16', '2026-11-22'],
    ['2027-01-01', 1, '2026-12-28', '2027-01-03'],
  ] as const)('%s, week from %i: %s – %s', (iso, start, first, last) => {
    expect(startOfWeek(iso, start)).toBe(first);
    expect(endOfWeek(iso, start)).toBe(last);
  });
});

describe('monthGrid', () => {
  const firstAndLast = (year: number, month: number, start: WeekStart) => {
    const grid = monthGrid(year, month, start);
    return [grid.length, grid[0]?.[0], grid[5]?.[6]];
  };

  it.each([
    [2026, 10, 1, '2026-10-26', '2026-12-06'],
    [2026, 10, 0, '2026-11-01', '2026-12-12'],
    [2026, 1, 0, '2026-02-01', '2026-03-14'],
    [2024, 1, 1, '2024-01-29', '2024-03-10'],
    [2027, 0, 1, '2026-12-28', '2027-02-07'],
  ] as const)('%i-%i from %i: %s … %s in six weeks', (year, month, start, first, last) => {
    expect(firstAndLast(year, month, start)).toEqual([6, first, last]);
  });

  it('holds seven consecutive days in every row', () => {
    const grid = monthGrid(2026, 10, 1);
    const flat = grid.flat();
    expect(grid.every((row) => row.length === 7)).toBe(true);
    flat.slice(1).forEach((iso, i) => expect(addDays(flat[i] ?? '', 1)).toBe(iso));
  });
});

describe('clampDate', () => {
  it.each([
    ['2026-11-18', undefined, undefined, '2026-11-18'],
    ['2026-11-18', '2026-11-20', undefined, '2026-11-20'],
    ['2026-11-18', undefined, '2026-11-10', '2026-11-10'],
    ['2026-11-18', '2026-11-01', '2026-11-30', '2026-11-18'],
  ])('%s within %s … %s → %s', (iso, min, max, out) => {
    expect(clampDate(iso, min, max)).toBe(out);
  });
});

describe('dayCount, sameMonth and todayIso', () => {
  it.each([
    ['2026-11-01', '2026-11-30', 30],
    ['2026-11-18', '2026-11-18', 1],
    ['2024-02-01', '2024-03-01', 30],
    ['2026-12-31', '2027-01-01', 2],
  ])('%s – %s is %i days', (start, end, days) => {
    expect(dayCount({ start, end })).toBe(days);
  });

  it('compares months', () => {
    expect(sameMonth('2026-11-01', '2026-11-30')).toBe(true);
    expect(sameMonth('2026-11-30', '2026-12-01')).toBe(false);
  });

  it('reads today in local time', () => {
    expect(todayIso(new Date(2026, 10, 18, 23, 59))).toBe('2026-11-18');
    expect(todayIso(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01');
  });
});
