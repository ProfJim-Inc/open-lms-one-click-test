import { z } from 'zod';

const count = z.int().nonnegative();

/** How many months `GET /me/progress/summary` looks back over, this one included. */
export const SUMMARY_MONTHS = 6;
/** The most courses in `recent`. */
export const SUMMARY_RECENT = 4;

/** A course the person has been in, with how far they are. */
export const MyRecentCourse = z.object({
  courseId: z.guid(),
  title: z.string(),
  state: z.enum(['in_progress', 'completed']),
  /** Share done, from 0 to 1. Always 1 once completed. */
  progress: z.number().min(0).max(1),
  lastActivityAt: z.iso.datetime(),
});
export type MyRecentCourse = z.infer<typeof MyRecentCourse>;

/** What the signed-in person's own courses add up to: the same courses as `GET /me/courses`. */
export const MyLearningSummary = z.object({
  asOf: z.iso.datetime(),
  courses: z.object({
    total: count,
    notStarted: count,
    inProgress: count,
    completed: count,
  }),
  /** Recorded by videos and packages only. A link or a tool records none. */
  timeSpentSeconds: z.number().min(0),
  /** Oldest first, this month last. Months are counted in UTC. */
  months: z
    .array(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), completed: count }))
    .length(SUMMARY_MONTHS),
  /** The courses the person was in last, newest first. */
  recent: z.array(MyRecentCourse).max(SUMMARY_RECENT),
});
export type MyLearningSummary = z.infer<typeof MyLearningSummary>;
