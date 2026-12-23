import { afterEach, describe, expect, it, vi } from 'vitest';
import { lastActiveDay } from '../last-active';

const NOW = new Date('2026-12-23T09:00:00.000Z');
const inUtc = (at: string) => lastActiveDay(at, NOW, 'utc');

describe('the day a person last learned', () => {
  it.each([
    ['2026-12-23T00:00:00.000Z', 'Today'],
    ['2026-12-22T23:59:00.000Z', 'Yesterday'],
    ['2026-12-21T12:00:00.000Z', '2 days ago'],
    ['2026-11-24T12:00:00.000Z', '29 days ago'],
    ['2026-11-23T12:00:00.000Z', '23 Nov 2026'],
  ])('%s reads as %s', (at, day) => {
    expect(inUtc(at)).toBe(day);
  });

  it('never speaks of the future when the two clocks differ', () => {
    expect(inUtc('2026-12-24T00:10:00.000Z')).toBe('Today');
  });

  describe('on the reader\u2019s own calendar', () => {
    const behindUtc = (minutes: number) =>
      vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(minutes);
    afterEach(() => vi.restoreAllMocks());

    it('is yesterday for a reader whose day had not turned yet', () => {
      behindUtc(5 * 60);
      expect(lastActiveDay('2026-12-23T04:00:00.000Z', NOW, 'reader')).toBe('Yesterday');
    });

    it('is today for a reader whose day had turned already', () => {
      behindUtc(-10 * 60);
      expect(lastActiveDay('2026-12-22T15:00:00.000Z', NOW, 'reader')).toBe('Today');
    });
  });
});
