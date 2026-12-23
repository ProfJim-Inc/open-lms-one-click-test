import { z } from 'zod';
import { hasUniqueKeys } from './unique.js';

/** Scores use 0–1, xAPI's `score.scaled`, so they convert without loss. */
const Scaled = z.number().min(0).max(1);

export const SkillScore = z.object({ skillId: z.uuid(), score: Scaled });
export type SkillScore = z.infer<typeof SkillScore>;

/**
 * Sent back after every attempt; it is the only way a learner's profile changes. It names only
 * the attempt: the LMS knows its learner and item, so a sender cannot score someone else.
 */
export const LearningResult = z.object({
  attemptId: z.uuid(),
  completed: z.boolean(),
  skillScores: z
    .array(SkillScore)
    .refine((scores) => hasUniqueKeys(scores, (s) => s.skillId), 'Each skill may be scored once'),
  score: Scaled.optional(),
  passed: z.boolean().optional(),
  at: z.iso.datetime(),
});
export type LearningResult = z.infer<typeof LearningResult>;

export interface XapiResult {
  score?: { scaled: number };
  success?: boolean;
  completion: boolean;
}

/** The xAPI `result` for this attempt, so learning records stay one xAPI event per attempt. */
export function toXapiResult(result: LearningResult): XapiResult {
  return {
    ...(result.score === undefined ? {} : { score: { scaled: result.score } }),
    ...(result.passed === undefined ? {} : { success: result.passed }),
    completion: result.completed,
  };
}
