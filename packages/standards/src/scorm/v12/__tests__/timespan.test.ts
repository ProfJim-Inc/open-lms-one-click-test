import { describe, expect, it } from 'vitest';
import { addTimespans, formatTimespan, parseTimespan, timespanToSeconds } from '../timespan.js';

describe('parseTimespan', () => {
  it('reads hours, minutes, seconds and hundredths as hundredths of a second', () => {
    expect(parseTimespan('00:00:00')).toBe(0);
    expect(parseTimespan('00:00:01')).toBe(100);
    expect(parseTimespan('00:01:00')).toBe(6_000);
    expect(parseTimespan('01:00:00')).toBe(360_000);
    expect(parseTimespan('0010:34:34.56')).toBe(10 * 360_000 + 34 * 6_000 + 3_456);
  });

  it('reads a single decimal digit as tenths', () => {
    expect(parseTimespan('00:00:01.5')).toBe(150);
    expect(parseTimespan('00:00:01.05')).toBe(105);
  });

  it('counts minutes and seconds above 59 at face value', () => {
    expect(parseTimespan('00:90:00')).toBe(90 * 6_000);
    expect(parseTimespan('00:00:75')).toBe(7_500);
  });

  it('returns undefined for anything that is not a CMITimespan', () => {
    expect(parseTimespan('')).toBeUndefined();
    expect(parseTimespan('1:00:00')).toBeUndefined();
    expect(parseTimespan('PT1H')).toBeUndefined();
  });
});

describe('formatTimespan', () => {
  it('writes four hour digits, two minute digits and seconds with hundredths', () => {
    expect(formatTimespan(0)).toBe('0000:00:00.00');
    expect(formatTimespan(150)).toBe('0000:00:01.50');
    expect(formatTimespan(360_000 + 6_000 + 105)).toBe('0001:01:01.05');
  });

  it('carries seconds into minutes and minutes into hours', () => {
    expect(formatTimespan(7_500)).toBe('0000:01:15.00');
    expect(formatTimespan(90 * 6_000)).toBe('0001:30:00.00');
  });

  it('lets the hours grow past four digits instead of wrapping', () => {
    expect(formatTimespan(9_999 * 360_000)).toBe('9999:00:00.00');
    expect(formatTimespan(10_000 * 360_000)).toBe('10000:00:00.00');
  });
});

describe('addTimespans', () => {
  it('adds two timespans', () => {
    expect(addTimespans('0000:00:00.00', '00:12:30')).toBe('0000:12:30.00');
    expect(addTimespans('00:59:59.99', '00:00:00.01')).toBe('0001:00:00.00');
  });

  it('adds past 99 hours', () => {
    expect(addTimespans('99:30:00', '00:45:00')).toBe('0100:15:00.00');
  });

  it('adds past 9999 hours', () => {
    expect(addTimespans('9999:30:00', '01:00:00')).toBe('10000:30:00.00');
  });

  it('adds a total that already grew past four hour digits', () => {
    expect(addTimespans('10000:30:00.00', '00:30:00')).toBe('10001:00:00.00');
  });

  it('treats an unreadable operand as zero', () => {
    expect(addTimespans('garbage', '00:00:05')).toBe('0000:00:05.00');
    expect(addTimespans('00:00:05', '')).toBe('0000:00:05.00');
  });

  it('does not lose hundredths over many additions', () => {
    let total = '0000:00:00.00';
    for (let i = 0; i < 1000; i += 1) {
      total = addTimespans(total, '00:00:00.01');
    }
    expect(total).toBe('0000:00:10.00');
  });
});

describe('timespanToSeconds', () => {
  it('converts to seconds with hundredths', () => {
    expect(timespanToSeconds('0001:30:00.00')).toBe(5400);
    expect(timespanToSeconds('00:00:01.5')).toBe(1.5);
    expect(timespanToSeconds('10000:00:00.00')).toBe(36_000_000);
  });

  it('returns zero for an unreadable value', () => {
    expect(timespanToSeconds('')).toBe(0);
  });
});
