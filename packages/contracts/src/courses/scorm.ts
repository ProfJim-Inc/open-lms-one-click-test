import { z } from 'zod';

export const ScormVersion = z.enum(['1.2', '2004']);
export type ScormVersion = z.infer<typeof ScormVersion>;

/** An uploaded package, now the one its course plays. */
export const ScormPackage = z.object({
  id: z.guid(),
  courseId: z.guid(),
  /** 1 for a course's first package, one more for each that replaces it. */
  version: z.int().positive(),
  scormVersion: ScormVersion,
  title: z.string(),
  fileCount: z.int().positive(),
  totalBytes: z.int().min(0),
  /** What the manifest asks for and the LMS does not do, or had to guess, by code. */
  warnings: z.array(z.string()),
  createdAt: z.iso.datetime(),
});
export type ScormPackage = z.infer<typeof ScormPackage>;

/** What the player page opens in its frame. */
export const ScormLaunch = z.object({
  scormVersion: ScormVersion,
  /** On the content origin. It carries this launch's secret, so it is for the frame only. */
  playerUrl: z.url(),
  /** After this the address answers nothing: launch again. */
  expiresAt: z.iso.datetime(),
});
export type ScormLaunch = z.infer<typeof ScormLaunch>;

/** Why the content cannot save. `offline` and `too_large` can pass; the others are for good. */
export const SCORM_STOP_REASONS = [
  'superseded',
  'ended',
  'not_allowed',
  'refused',
  'offline',
  'too_large',
] as const;

/**
 * What the frame tells the player page with `postMessage`. A hint to read the course again,
 * never a result: the page must check that `event.source` is its own frame.
 */
export const ScormPlayerMessage = z.discriminatedUnion('event', [
  z.object({ source: z.literal('open-lms-scorm'), event: z.enum(['ready', 'saved', 'finished']) }),
  z.object({
    source: z.literal('open-lms-scorm'),
    event: z.literal('stopped'),
    reason: z.enum(SCORM_STOP_REASONS),
  }),
]);
export type ScormPlayerMessage = z.infer<typeof ScormPlayerMessage>;
