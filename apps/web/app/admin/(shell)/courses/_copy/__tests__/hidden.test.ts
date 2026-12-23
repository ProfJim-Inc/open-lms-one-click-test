// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { LearnerCounts } from '../../_course/model';
import { hiddenText } from '../hidden';

const said = (counts: LearnerCounts | null | undefined, state: 'ready' | 'published' = 'ready') =>
  hiddenText({ state, counts })?.replaceAll('\u00a0', ' ') ?? null;

describe('who does not see a draft', () => {
  it.each([
    [1, 0, 'Not visible to 1 learner'],
    [2, 0, 'Not visible to 2 learners'],
    [1204, 0, 'Not visible to 1,204 learners'],
    // Completed before it was unpublished, so they still see it.
    [3, 1, 'Not visible to 2 of 3 learners'],
    [3, 2, 'Not visible to 1 of 3 learners'],
    [3, 3, null],
    [0, 0, null],
  ])('for %i learners of whom %i completed it', (learners, completed, text) => {
    expect(said({ learners, completed })).toBe(text);
  });

  it('is nobody once the course is published, and not said while it is not known', () => {
    expect(said({ learners: 2, completed: 0 }, 'published')).toBeNull();
    expect(said(null)).toBeNull();
    expect(said(undefined)).toBeNull();
  });
});
