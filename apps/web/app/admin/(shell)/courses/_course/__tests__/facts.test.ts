import { describe, expect, it } from 'vitest';
import { completionOf, readableTime } from '../facts';

describe('a time people read', () => {
  it.each([
    [0, '0 s'],
    [45.9, '45 s'],
    [720, '12 min'],
    [754, '12 min 34 s'],
    [3600, '1 h'],
    [3905, '1 h 5 min'],
  ])('%d seconds', (seconds, text) => expect(readableTime(seconds)).toBe(text));
});

describe('when a page is done', () => {
  it.each([
    ['on_confirm', 'Done when the learner says they have finished'],
    ['on_open', 'Done as soon as the learner opens it'],
  ] as const)('%s', (completionRule, text) => {
    const url = 'https://learn.example.org/price';
    expect(completionOf({ kind: 'link', url, completionRule })).toBe(text);
  });
});
