import { describe, expect, it } from 'vitest';
import { rangeFor, STRETCH_BYTES } from '../range.js';

const SIZE = 1000;

describe('the bytes a Range header asks for', () => {
  it.each([
    ['bytes=0-99', { start: 0, end: 99 }],
    ['bytes=0-', { start: 0, end: 999 }],
    ['bytes=900-5000', { start: 900, end: 999 }],
    ['bytes=999-999', { start: 999, end: 999 }],
    ['bytes=-100', { start: 900, end: 999 }],
    ['bytes=-5000', { start: 0, end: 999 }],
    ['BYTES=1-2', { start: 1, end: 2 }],
  ])('%s', (header, range) => {
    expect(rangeFor(header, SIZE)).toEqual(range);
  });

  it.each(['bytes=1000-', 'bytes=5000-6000', 'bytes=-0'])('%s is outside the file', (header) => {
    expect(rangeFor(header, SIZE)).toBe('unsatisfiable');
  });

  it.each([
    undefined,
    '',
    'bytes=',
    'bytes=-',
    'bytes=5-1',
    'bytes=0-1,5-9',
    'items=0-1',
    'bytes=a-b',
  ])('%s gets the whole file', (header) => {
    expect(rangeFor(header, SIZE)).toBe('whole');
  });

  it('gets one stretch at most when it names an end, as Safari does', () => {
    const size = 10 * STRETCH_BYTES;
    const stretch = { start: 5, end: 5 + STRETCH_BYTES - 1 };
    expect(rangeFor(`bytes=5-${size - 1}`, size)).toEqual(stretch);
    expect(rangeFor(`bytes=-${size - 5}`, size)).toEqual(stretch);
  });

  it('gets all of the rest when it names no end: WebKit on Linux never asks for more', () => {
    const size = 10 * STRETCH_BYTES;
    expect(rangeFor('bytes=5-', size)).toEqual({ start: 5, end: size - 1 });
  });
});
