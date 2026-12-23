import { describe, expect, it } from 'vitest';
import { isWithinWeek, lastWeek, toDays, toTimes } from '../dates';

describe('days where the reader is, and moments the API compares', () => {
  it('covers the whole of the last day', () => {
    const { from, to } = toTimes({ start: '2026-12-01', end: '2026-12-01' });
    expect(new Date(from)).toEqual(new Date(2026, 11, 1));
    expect(new Date(to)).toEqual(new Date(2026, 11, 2));
  });

  it.each([
    ['2026-12-01', '2026-12-31'],
    ['2026-03-28', '2026-03-30'],
    ['2026-10-24', '2026-11-02'],
  ])('reads %s to %s back as the same days', (start, end) => {
    const { from, to } = toTimes({ start, end });
    expect(toDays(from, to)).toEqual({ start, end });
  });

  it('has no days without a start', () => {
    expect(toDays(null, '2026-12-01T00:00:00Z')).toBeNull();
    expect(toDays(null, null)).toBeNull();
  });

  it('runs to today without an end', () => {
    const from = new Date(2026, 11, 1).toISOString();
    expect(toDays(from, null, new Date(2026, 11, 22, 9))).toEqual({
      start: '2026-12-01',
      end: '2026-12-22',
    });
  });

  it.each([
    ['a week', '2026-12-08T00:00:00Z', true],
    ['two weeks', '2026-12-15T00:00:00Z', false],
    ['no end', null, false],
  ])('knows whether %s is within a week', (_what, to, within) => {
    expect(isWithinWeek({ from: '2026-12-01T00:00:00Z', to })).toBe(within);
  });

  it('counts today in the last seven days', () => {
    const { from, to } = lastWeek(new Date(2026, 11, 22, 15, 30));
    expect(toDays(from, to)).toEqual({ start: '2026-12-16', end: '2026-12-22' });
  });
});
