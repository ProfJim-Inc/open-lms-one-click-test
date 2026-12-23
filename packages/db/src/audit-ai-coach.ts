import { oneOf } from './audit-roles.js';

/** What an admin can change on the coach. Only these names are recorded, never the values. */
const COACH_FIELDS = ['coachOn', 'coachName', 'coachLink', 'coachPicture'] as const;
export type AiCoachField = (typeof COACH_FIELDS)[number];

export interface AiCoachAudit {
  'ai_coach.changed': { changed: AiCoachField[] };
}

export const AI_COACH_DETAILS = {
  'ai_coach.changed': ({ changed }: AiCoachAudit['ai_coach.changed']) => ({
    changed: changed.map((field) => oneOf(COACH_FIELDS, field, 'a changed field')),
  }),
};

export const AI_COACH_TARGETS = {
  'ai_coach.changed': 'organisation',
} as const satisfies Record<keyof AiCoachAudit, string>;
