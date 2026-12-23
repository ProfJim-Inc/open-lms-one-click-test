import { describe, expect, it } from 'vitest';
import { charactersIn, cut, isLongerThan } from '../values.js';

const SMILE = '\u{1F600}';

// RTE 4.1.1.7: an SPM counts characters. A character outside the basic plane is a pair of
// UTF-16 code units, and only a real pair is counted once.
describe('charactersIn', () => {
  it.each([
    ['', 0],
    ['caf\u00E9', 4],
    ['a\u{1F600}b\u{1F600}', 4],
    // Half of a pair on its own is one character.
    ['\uD83D', 1],
    ['\uD83Da', 2],
    ['\uDE00\uD83D\u{1F600}', 3],
  ])('counts %j as %s', (text, count) => {
    expect(charactersIn(text)).toBe(count);
  });
});

describe('cut', () => {
  it('counts a pair as one character', () => {
    expect(cut(`a${SMILE}b`, 2).value).toBe(`a${SMILE}`);
  });

  it('keeps text with fewer characters than the limit whole, though it has more code units', () => {
    expect(cut(SMILE.repeat(3), 5)).toEqual({ value: SMILE.repeat(3), note: '' });
    expect(isLongerThan(SMILE.repeat(3), 5)).toBe(false);
  });

  it.each([
    ['a lone first half before a character above the pairs', 'a\uD83D\uE000b', 'a\uD83D'],
    ['a character above the pairs before a lone second half', 'a\uE000\uDC00b', 'a\uE000'],
  ])('does not count %s as a pair', (_label, value, kept) => {
    expect(cut(value, 2).value).toBe(kept);
  });
});
