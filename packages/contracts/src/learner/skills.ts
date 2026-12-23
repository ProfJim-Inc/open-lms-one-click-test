import { z } from 'zod';

/** One 1–5 scale for both learner levels and role targets, so gaps compare like with like. */
export const SkillLevel = z.number().int().min(1).max(5);
export type SkillLevel = z.infer<typeof SkillLevel>;

export const Skill = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(1000).optional(),
});
export type Skill = z.infer<typeof Skill>;

/** Gaps are measured against the role's target, not set per learner. */
export const RoleSkillTarget = z.object({
  jobRoleId: z.uuid(),
  skillId: z.uuid(),
  targetLevel: SkillLevel,
});
export type RoleSkillTarget = z.infer<typeof RoleSkillTarget>;
