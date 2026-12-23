import { z } from 'zod';

/** An uploaded cmi5 package, now the one its course plays. */
export const Cmi5Package = z.object({
  id: z.guid(),
  courseId: z.guid(),
  /** 1 for a course's first package, one more for each that replaces it. */
  version: z.int().positive(),
  title: z.string(),
  fileCount: z.int().positive(),
  totalBytes: z.int().min(0),
  /** What the course structure asks for and the LMS does not do, or had to guess, by code. */
  warnings: z.array(z.string()),
  createdAt: z.iso.datetime(),
});
export type Cmi5Package = z.infer<typeof Cmi5Package>;

/** What the player page opens for a cmi5 course. */
export const Cmi5Launch = z.object({
  /** It carries this launch's secrets and works once, so it is never shown, kept or shared. */
  launchUrl: z.url(),
  /** `OwnWindow`: the content must not be put in a frame. */
  launchMethod: z.enum(['AnyWindow', 'OwnWindow']),
  /** After this the content can no longer save: launch again. */
  expiresAt: z.iso.datetime(),
});
export type Cmi5Launch = z.infer<typeof Cmi5Launch>;
