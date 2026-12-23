import { z } from 'zod';
import { BrandPicture } from './brand.js';
import { ContentUrl } from './courses/content.js';

export const COACH_NAME_MAX = 60;

/** Where the coach opens. It is framed beside the learner's page, so https and nothing else. */
export const CoachUrl = ContentUrl.refine(
  (value) => value.startsWith('https://'),
  'Give an address that starts with https://',
);

/** What an admin sets on the organisation's coach. Null: what the install has. */
export const AiCoachBody = z.strictObject({
  /** Off takes the coach away from every learner screen. */
  isOn: z.boolean(),
  name: z.string().trim().min(1).max(COACH_NAME_MAX).nullable(),
  url: CoachUrl.nullable(),
});
export type AiCoachBody = z.infer<typeof AiCoachBody>;

/** The coach the organisation's learners see. One that nobody changed is on, with all else null. */
export const AiCoach = z.object({
  isOn: z.boolean(),
  name: z.string().nullable(),
  url: z.string().nullable(),
  /** `version` is new each time the picture changes. */
  picture: z.object({ version: z.uuid() }).nullable(),
});
export type AiCoach = z.infer<typeof AiCoach>;

export const AiCoachPicture = BrandPicture;
export type AiCoachPicture = z.infer<typeof AiCoachPicture>;
