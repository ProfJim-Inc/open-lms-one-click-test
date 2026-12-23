import { z } from 'zod';
import { pageOf, PageQuery } from '../courses/paging.js';

const Id = z.guid();
const Timestamp = z.iso.datetime();
const Count = z.number().int().min(0);

/**
 * How far one person is. Only published courses count: a learner cannot open the others.
 * `completedAt` is set while every counted course is completed (and there is one), and is the
 * latest of those completions. `overdue`: past `dueAt`, not completed, with something to do.
 * `dueAt` is null when no assignment gives this person one, also when they joined after a fixed
 * date had passed.
 */
export const PathStanding = z.object({
  assignedAt: Timestamp,
  dueAt: Timestamp.nullable(),
  overdue: z.boolean(),
  completedCourses: Count,
  totalCourses: Count,
  completedAt: Timestamp.nullable(),
});
export type PathStanding = z.infer<typeof PathStanding>;

export const NextCourse = z.object({ id: Id, title: z.string() }).nullable();

/** One of my paths, with the first course in order I have not completed. */
export const MyPath = PathStanding.extend({
  id: Id,
  title: z.string(),
  description: z.string().nullable(),
  nextCourse: NextCourse,
});
export type MyPath = z.infer<typeof MyPath>;

export const MyPathCourse = z.object({
  id: Id,
  title: z.string(),
  completedAt: Timestamp.nullable(),
});

/** One of my paths, with its published courses in order. */
export const MyPathDetail = MyPath.extend({ courses: z.array(MyPathCourse) });
export type MyPathDetail = z.infer<typeof MyPathDetail>;

export const MyPaths = pageOf(MyPath);
export type MyPaths = z.infer<typeof MyPaths>;

export const MyPathsQuery = PageQuery;
export type MyPathsQuery = z.infer<typeof MyPathsQuery>;

/** A path someone the caller may see is on; its counts are asked for one path at a time. */
export const ReportedPath = z.object({ id: Id, title: z.string() });
export type ReportedPath = z.infer<typeof ReportedPath>;

/** Counts over the people the caller may see, deactivated people left out. */
export const PathReport = ReportedPath.extend({
  learners: Count,
  completed: Count,
  overdue: Count,
});
export type PathReport = z.infer<typeof PathReport>;

export const ReportedPaths = pageOf(ReportedPath);
export type ReportedPaths = z.infer<typeof ReportedPaths>;

export const ReportedPathsQuery = PageQuery;
export type ReportedPathsQuery = z.infer<typeof ReportedPathsQuery>;

/** A person on a path. */
export const PathLearner = PathStanding.extend({
  userId: Id,
  displayName: z.string().nullable(),
  /** Only for someone without a name, as in the course report. Null for everyone else. */
  email: z.string().nullable(),
});
export type PathLearner = z.infer<typeof PathLearner>;

/** `overdue`: only the people who are late now, most overdue first. `all`: everyone on the path. */
export const PathLearnersQuery = PageQuery.extend({
  status: z.enum(['overdue', 'all']).default('all'),
});
export type PathLearnersQuery = z.infer<typeof PathLearnersQuery>;

export const PathLearners = pageOf(PathLearner);
export type PathLearners = z.infer<typeof PathLearners>;
