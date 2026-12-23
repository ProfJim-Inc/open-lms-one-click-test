import { describe, expect, it } from 'vitest';
import { ATTEMPT_ID, DISCOVERY, ISSUED_AT, NEGOTIATION, USER_ID } from '../__fixtures__/ids.js';
import { LearningResult, toXapiResult } from '../learning-result.js';

function result(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    attemptId: ATTEMPT_ID,
    completed: true,
    skillScores: [
      { skillId: NEGOTIATION, score: 0.6 },
      { skillId: DISCOVERY, score: 0.9 },
    ],
    score: 0.75,
    passed: true,
    at: ISSUED_AT,
    ...overrides,
  };
}

describe('LearningResult', () => {
  it('accepts one attempt with a score per skill', () => {
    expect(LearningResult.safeParse(result()).success).toBe(true);
  });
  it('accepts a practice attempt with no overall score or pass', () => {
    const practice = result({ score: undefined, passed: undefined });
    expect(LearningResult.safeParse(practice).success).toBe(true);
  });
  it.each([-0.1, 1.1])('rejects an overall score of %s, outside 0–1', (score) => {
    expect(LearningResult.safeParse(result({ score })).success).toBe(false);
  });
  it('takes the learner from the attempt, never from the sender', () => {
    const parsed = LearningResult.parse(result({ userId: USER_ID }));
    expect(parsed).not.toHaveProperty('userId');
  });
  it('rejects a result that does not say whether the attempt was finished', () => {
    expect(LearningResult.safeParse(result({ completed: undefined })).success).toBe(false);
  });
  it('rejects the same skill scored twice', () => {
    const twice = [
      { skillId: NEGOTIATION, score: 0.6 },
      { skillId: NEGOTIATION, score: 0.7 },
    ];
    expect(LearningResult.safeParse(result({ skillScores: twice })).success).toBe(false);
  });
});

describe('toXapiResult', () => {
  it('maps score and pass to xAPI result.score.scaled and result.success', () => {
    const parsed = LearningResult.parse(result());
    expect(toXapiResult(parsed)).toEqual({
      score: { scaled: 0.75 },
      success: true,
      completion: true,
    });
  });
  it('leaves out score and success when the attempt has none', () => {
    const parsed = LearningResult.parse(result({ score: undefined, passed: undefined }));
    expect(toXapiResult(parsed)).toEqual({ completion: true });
  });
  it('reports an unfinished attempt as not complete', () => {
    const parsed = LearningResult.parse(result({ completed: false, passed: undefined }));
    expect(toXapiResult(parsed)).toEqual({ score: { scaled: 0.75 }, completion: false });
  });
});
