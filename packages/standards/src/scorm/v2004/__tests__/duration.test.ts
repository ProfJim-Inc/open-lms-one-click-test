import { describe, expect, it } from 'vitest';
import {
  addDurations,
  durationToSeconds,
  formatDuration,
  isDuration,
  parseDuration,
} from '../duration.js';

describe('timeinterval(second,10,2), RTE 4.1.1.7', () => {
  it.each([
    ['PT0S', 0],
    ['PT1H5M', 3900],
    ['PT3H5M', 11100],
    ['P1DT1S', 86401],
    ['PT1.5S', 1.5],
    ['PT0.05S', 0.05],
    ['PT90M', 5400],
    ['P2D', 172800],
    ['PT05M', 300],
    ['P1Y', 31536000],
    ['P1M', 2628000],
    ['P1Y3M2DT3H', 31536000 + 3 * 2628000 + 2 * 86400 + 3 * 3600],
  ])('reads %s as %s seconds', (text, seconds) => {
    expect(isDuration(text)).toBe(true);
    expect(parseDuration(text)).toBe(seconds);
    expect(durationToSeconds(text)).toBe(seconds);
  });

  it.each([
    ['empty', ''],
    ['only the designator', 'P'],
    ['a T with nothing after it', 'PT'],
    ['a trailing T', 'P1DT'],
    ['no designator', '1H'],
    ['lower case', 'pt1h'],
    ['a time part without T', 'P1H'],
    ['parts out of order', 'PT1M1H'],
    ['a negative part', 'PT-1S'],
    ['a leading minus', '-PT1S'],
    ['three decimals', 'PT1.555S'],
    ['a fraction on minutes', 'PT1.5M'],
    ['a decimal comma', 'PT1,5S'],
    ['a SCORM 1.2 timespan', '00:05:00'],
    ['spaces', ' PT1S'],
    ['weeks', 'P1W'],
    ['a point without digits', 'PT1.S'],
  ])('refuses %s', (_label, text) => {
    expect(isDuration(text)).toBe(false);
    expect(parseDuration(text)).toBeUndefined();
  });

  it('refuses a duration too long to count exactly', () => {
    expect(isDuration(`PT${'9'.repeat(30)}S`)).toBe(false);
  });

  it('refuses a duration longer than 64 characters, however it reads', () => {
    expect(isDuration(`PT${'0'.repeat(60)}1S`)).toBe(true);
    expect(isDuration(`PT${'0'.repeat(61)}1S`)).toBe(false);
    expect(isDuration(`PT${'0'.repeat(1_000_000)}1S`)).toBe(false);
  });

  it('counts an unreadable duration as zero seconds', () => {
    expect(durationToSeconds('nonsense')).toBe(0);
  });

  it.each([
    [0, 'PT0S'],
    [1, 'PT1S'],
    [60, 'PT1M'],
    [3600, 'PT1H'],
    [3661, 'PT1H1M1S'],
    [3900, 'PT1H5M'],
    [1.5, 'PT1.5S'],
    [0.05, 'PT0.05S'],
    [90061.25, 'PT25H1M1.25S'],
    [0.004, 'PT0S'],
    [-5, 'PT0S'],
    [-3661.5, 'PT0S'],
    [Number.NEGATIVE_INFINITY, 'PT0S'],
    [Number.NaN, 'PT0S'],
  ])('writes %s seconds as %s, in hours, minutes and seconds only', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
    expect(isDuration(formatDuration(seconds))).toBe(true);
  });

  it.each([Number.POSITIVE_INFINITY, 1e300])(
    'writes %s seconds as the longest time that can be counted',
    (seconds) => {
      expect(formatDuration(seconds)).toBe(formatDuration(Number.MAX_SAFE_INTEGER / 100));
      expect(isDuration(formatDuration(seconds))).toBe(true);
    },
  );

  it('adds durations without floating point drift', () => {
    expect(addDurations('PT0.1S', 'PT0.2S')).toBe('PT0.3S');
    expect(addDurations('PT59M59.99S', 'PT0.01S')).toBe('PT1H');
    expect(addDurations('PT1H', 'P1D')).toBe('PT25H');
    expect(addDurations('PT0S', 'PT0S')).toBe('PT0S');
  });

  it('stops at the longest time it can count, and never loses the total', () => {
    const huge = 'P2856000Y';
    const most = addDurations(huge, huge);
    expect(isDuration(most)).toBe(true);
    expect(durationToSeconds(most)).toBeGreaterThan(durationToSeconds(huge));
    expect(addDurations(most, 'PT1H')).toBe(most);
    expect(addDurations(most, most)).toBe(most);
  });

  it('counts an unreadable duration as zero when adding', () => {
    expect(addDurations('PT1H', 'nonsense')).toBe('PT1H');
    expect(addDurations('', 'PT5S')).toBe('PT5S');
  });
});
