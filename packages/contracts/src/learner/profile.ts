import { z } from 'zod';
import { SkillLevel } from './skills.js';
import { hasUniqueKeys } from './unique.js';

interface Standing {
  level?: number;
  target?: number;
  gap?: number;
}

// A gap exists only when both ends are known, so an unassessed skill never looks like a weakness.
function hasConsistentGap({ level, target, gap }: Standing): boolean {
  if (level === undefined || target === undefined) {
    return gap === undefined && (level !== undefined || target !== undefined);
  }
  return gap === target - level;
}

/** A skill the learner was levelled in, their job role targets, or both. */
export const SkillStanding = z
  .object({
    skillId: z.uuid(),
    name: z.string().min(1),
    level: SkillLevel.optional(),
    target: SkillLevel.optional(),
    gap: z.number().int().optional(),
  })
  .refine(hasConsistentGap, 'gap is target minus level, and only when both are known');
export type SkillStanding = z.infer<typeof SkillStanding>;

const Team = z.object({ id: z.uuid(), name: z.string().trim().min(1) });

function weaknessesHaveGaps(profile: { skills: SkillStanding[]; weaknesses: string[] }): boolean {
  const withGap = new Set(profile.skills.filter((s) => (s.gap ?? 0) > 0).map((s) => s.skillId));
  return profile.weaknesses.every((skillId) => withGap.has(skillId));
}

/** The one profile per learner that every coach, roleplay, test and the tutor read. */
export const LearnerProfile = z
  .object({
    userId: z.uuid(),
    jobRole: z.object({ id: z.uuid(), name: z.string().trim().min(1) }).optional(),
    teams: z
      .array(Team)
      .refine((teams) => hasUniqueKeys(teams, (t) => t.id), 'Each team may appear once'),
    skills: z
      .array(SkillStanding)
      .refine((skills) => hasUniqueKeys(skills, (s) => s.skillId), 'Each skill may appear once'),
    /** Skill ids with a gap, worst first. */
    weaknesses: z.array(z.uuid()),
    updatedAt: z.iso.datetime(),
  })
  .refine(weaknessesHaveGaps, 'A weakness must be a skill with a gap');
export type LearnerProfile = z.infer<typeof LearnerProfile>;
