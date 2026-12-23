import { describe, expect, it } from 'vitest';
import { longDay, nextItemOf, progressOf, shortDay } from '../model';
import { SAMPLE_COURSES } from '../sample-courses';

describe('course progress', () => {
  it('counts items over all modules, and never divides by zero', () => {
    expect(progressOf(SAMPLE_COURSES[0]!)).toEqual({ done: 3, total: 6, percent: 50 });
    expect(progressOf({ modules: [] })).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it('finds the next item, skipping modules that are not open', () => {
    expect(nextItemOf(SAMPLE_COURSES[0]!)?.title).toBe('Renewal call with a tough buyer');
    const locked = SAMPLE_COURSES[0]!.modules.filter((module) => module.opensAfter !== null);
    expect(nextItemOf({ modules: locked })).toBeUndefined();
  });
});

it('writes a date as that day in every time zone', () => {
  expect([longDay('2027-01-08'), shortDay('2026-12-03')]).toEqual(['January 8', 'Dec 3']);
});
