import { describe, expect, it } from 'vitest';
import { calendarMove } from '../calendarKeys';

const at = '2026-11-18';

describe('calendarMove', () => {
  it.each([
    ['ArrowLeft', false, '2026-11-17'],
    ['ArrowRight', false, '2026-11-19'],
    ['ArrowUp', false, '2026-11-11'],
    ['ArrowDown', false, '2026-11-25'],
    ['PageUp', false, '2026-10-18'],
    ['PageDown', false, '2026-12-18'],
    ['PageUp', true, '2025-11-18'],
    ['PageDown', true, '2027-11-18'],
    ['Home', false, '2026-11-16'],
    ['End', false, '2026-11-22'],
  ])('%s (shift %s) → %s', (key, shiftKey, out) => {
    expect(calendarMove({ key, shiftKey }, at, { weekStart: 1 })).toBe(out);
  });

  it('follows the week start for Home and End', () => {
    expect(calendarMove({ key: 'Home', shiftKey: false }, at, { weekStart: 0 })).toBe('2026-11-15');
    expect(calendarMove({ key: 'End', shiftKey: false }, at, { weekStart: 0 })).toBe('2026-11-21');
  });

  it('clamps month steps to the shorter month', () => {
    const move = calendarMove({ key: 'PageDown', shiftKey: false }, '2026-01-31', { weekStart: 1 });
    expect(move).toBe('2026-02-28');
  });

  it('stays inside min and max', () => {
    const limits = { weekStart: 1 as const, min: '2026-11-15', max: '2026-11-20' };
    expect(calendarMove({ key: 'ArrowDown', shiftKey: false }, at, limits)).toBe('2026-11-20');
    expect(calendarMove({ key: 'PageUp', shiftKey: false }, at, limits)).toBe('2026-11-15');
  });

  it('ignores keys that do not navigate', () => {
    expect(calendarMove({ key: 'a', shiftKey: false }, at, { weekStart: 1 })).toBeNull();
    expect(calendarMove({ key: 'Enter', shiftKey: false }, at, { weekStart: 1 })).toBeNull();
  });
});
