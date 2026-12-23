import { describe, expect, it } from 'vitest';
import { addEntries } from '../chipModel';
import type { ChipRules } from '../chipModel';

const withEdu: ChipRules = {
  normalize: (text) => `${text.trim()}.edu`,
  duplicateMessage: (text) => `"${text}" is already added.`,
};

describe('addEntries', () => {
  it('returns a refused entry to the draft as typed, not normalized', () => {
    const result = addEntries(['a.edu'], ['a'], withEdu);
    expect(result.chips).toEqual(['a.edu']);
    expect(result.draft).toBe('a');
    expect(result.problem).toBe('"a.edu" is already added.');
  });

  it('keeps the refused entry and every one after it as typed', () => {
    const result = addEntries(['b.edu'], [' x ', 'b', ' c'], withEdu);
    expect(result.chips).toEqual(['b.edu', 'x.edu']);
    expect(result.draft).toBe('b, c');
  });

  it('skips entries that normalize to nothing', () => {
    const trim: ChipRules = { ...withEdu, normalize: (text) => text.trim() };
    expect(addEntries([], ['', ' a ', '  '], trim)).toEqual({
      chips: ['a'],
      draft: '',
      problem: null,
    });
  });
});
