import { z } from 'zod';
import { AttemptProgress, ItemCounts, LaunchResponse, LearnerCompletion } from './attempt.js';
import { CourseKind } from './content.js';

export const LearnerState = z.enum(['not_started', 'in_progress', 'completed']);
export type LearnerState = z.infer<typeof LearnerState>;

/** An item as its learner sees it before opening it. The address comes only with a launch. */
export const MyItem = z.object({
  id: z.guid(),
  title: z.string(),
  description: z.string().nullable(),
  kind: CourseKind,
  durationSeconds: z.int().nullable(),
  /** The site a link opens, for the page to name before the click. Null for other kinds. */
  linkHost: z.string().nullable(),
  completion: LearnerCompletion,
  state: LearnerState,
  /** The person's own attempt at this item. Reports and "I have finished" go to its id. */
  attempt: AttemptProgress.nullable(),
});
export type MyItem = z.infer<typeof MyItem>;

export const MyModule = z.object({
  id: z.guid(),
  /** Null for the one part of a course that was never divided. */
  title: z.string().nullable(),
  items: z.array(MyItem),
});
export type MyModule = z.infer<typeof MyModule>;

/**
 * What one of my courses is made of and how far I am in each item. Any course has one: a course
 * that was never divided answers as one module with one item, both with the course's own id. It
 * only reads: nothing starts and nothing completes.
 */
export const MyOutline = z.object({
  courseId: z.guid(),
  title: z.string(),
  state: LearnerState,
  /** Kept from the first time every item was done, also when an item is added later. */
  completedAt: z.iso.datetime().nullable(),
  /** Whether its items can be opened now. False once unpublished. */
  available: z.boolean(),
  itemCounts: ItemCounts,
  /** The course as a whole: the average of its items. Nothing is reported to its id. */
  attempt: AttemptProgress.nullable(),
  modules: z.array(MyModule),
});
export type MyOutline = z.infer<typeof MyOutline>;

/** As for a course, but `attempt` is the item's own. `course` is the course the item is in. */
export const ItemLaunchResponse = LaunchResponse.extend({
  item: z.object({ id: z.guid(), title: z.string() }),
});
export type ItemLaunchResponse = z.infer<typeof ItemLaunchResponse>;
