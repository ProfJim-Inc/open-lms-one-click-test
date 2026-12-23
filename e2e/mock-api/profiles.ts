/** The skills the mock organisation measures, as `/me/profile` tells them to a learner. */
import type { LearnerProfile } from '@open-lms/contracts';
import { PEOPLE, type PersonKey } from './personas.ts';

export const SKILL_IDS = {
  discovery: '6e6e6e6e-0000-4000-8000-000000000001',
  forecasting: '6e6e6e6e-0000-4000-8000-000000000002',
  negotiation: '6e6e6e6e-0000-4000-8000-000000000003',
  objections: '6e6e6e6e-0000-4000-8000-000000000004',
} as const;

// By name, as the API sorts them. One above its target, one with no target, one never measured.
const SKILLS: LearnerProfile['skills'] = [
  { skillId: SKILL_IDS.discovery, name: 'Discovery', level: 4, target: 3, gap: -1 },
  { skillId: SKILL_IDS.forecasting, name: 'Forecasting', level: 3 },
  { skillId: SKILL_IDS.negotiation, name: 'Negotiation', level: 2, target: 4, gap: 2 },
  { skillId: SKILL_IDS.objections, name: 'Objection handling', target: 3 },
];

/** Only the learner with courses under way has been measured; everyone else has no skills yet. */
export function profileOf(person: PersonKey): LearnerProfile {
  const measured = person === 'learner';
  return {
    userId: PEOPLE[person].id,
    teams: [],
    skills: measured ? structuredClone(SKILLS) : [],
    weaknesses: measured ? [SKILL_IDS.negotiation] : [],
    updatedAt: '2026-12-14T09:00:00.000Z',
  };
}
