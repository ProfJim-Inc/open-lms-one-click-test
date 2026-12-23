import { describe, expect, it } from 'vitest';
import { nextPhase, timedStep } from '../useSkeletonPhase';
import type { SkeletonPhaseOptions } from '../useSkeletonPhase';

const options: SkeletonPhaseOptions = {
  loading: false,
  delay: 300,
  enterMs: 520,
  reduced: false,
};

describe('nextPhase (when loading changes)', () => {
  it.each([
    ['skeleton', true, false, 'skeleton'],
    ['content', true, false, 'waiting'],
    ['skeleton', false, false, 'entering'],
    ['waiting', false, false, 'content'],
    ['skeleton', false, true, 'content'],
  ] as const)('%s with loading=%s, reduced=%s → %s', (phase, loading, reduced, expected) => {
    expect(nextPhase(phase, loading, reduced)).toBe(expected);
  });
});

describe('timedStep (phases that move on by themselves)', () => {
  it.each([
    ['waiting', ['skeleton', 300]],
    ['entering', ['content', 520]],
    ['skeleton', null],
    ['content', null],
  ] as const)('%s → %j', (phase, expected) => {
    expect(timedStep(phase, options)).toEqual(expected);
  });
});
