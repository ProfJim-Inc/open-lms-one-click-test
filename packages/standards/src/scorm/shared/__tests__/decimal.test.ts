import { describe, expect, it } from 'vitest';
import { plainDecimal } from '../decimal.js';

describe('plainDecimal', () => {
  it.each([
    [0, '0'],
    [-0, '0'],
    [80, '80'],
    [-0.5, '-0.5'],
    [0.0000001, '0.0000001'],
    [-2.5e-8, '-0.000000025'],
    [100 / 3, '33.333333333333336'],
  ])('writes %s as %s', (value, text) => {
    expect(plainDecimal(value)).toBe(text);
  });

  it('writes out an exponent of up to 200 and reads back the same number', () => {
    const text = plainDecimal(1e-200);
    expect(text).toBe(`0.${'0'.repeat(199)}1`);
    expect(Number(text)).toBe(1e-200);
  });

  it('writes anything smaller as zero', () => {
    expect(plainDecimal(1e-201)).toBe('0');
  });
});
