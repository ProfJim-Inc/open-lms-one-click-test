import { z } from 'zod';
import { Description, MAX_SEARCH_LENGTH, NO_CONTROL, oneLine, Title } from '../courses/course.js';
import { pageOf, PageQuery } from '../courses/paging.js';

/** The most courses one path can hold. */
export const MAX_PATH_COURSES = 50;

const Id = z.guid().toLowerCase();
const Timestamp = z.iso.datetime();

export const PathParams = z.object({ pathId: Id });
export type PathParams = z.infer<typeof PathParams>;

export const CreatePathBody = z.strictObject({ title: Title, description: Description.optional() });
export type CreatePathBody = z.infer<typeof CreatePathBody>;

/** Only the fields sent change. */
export const UpdatePathBody = z
  .strictObject({ title: Title.optional(), description: Description.optional() })
  .refine((body) => Object.values(body).some((value) => value !== undefined), 'Nothing to change');
export type UpdatePathBody = z.infer<typeof UpdatePathBody>;

/** The whole list of courses, in the order learners should take them. */
export const SetPathCoursesBody = z.strictObject({
  courseIds: z
    .array(Id)
    .max(MAX_PATH_COURSES)
    .refine((ids) => new Set(ids).size === ids.length, 'A course can come only once'),
});
export type SetPathCoursesBody = z.infer<typeof SetPathCoursesBody>;

export const PathCourse = z.object({ id: Id, title: z.string(), published: z.boolean() });
export type PathCourse = z.infer<typeof PathCourse>;

export const PathSummary = z.object({
  id: Id,
  title: z.string(),
  description: z.string().nullable(),
  courseCount: z.number().int().min(0),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type PathSummary = z.infer<typeof PathSummary>;

/** A path with its courses in order. */
export const LearningPath = PathSummary.extend({ courses: z.array(PathCourse) });
export type LearningPath = z.infer<typeof LearningPath>;

export const PathListQuery = PageQuery.extend({
  search: z.string().trim().min(1).max(MAX_SEARCH_LENGTH).refine(oneLine, NO_CONTROL).optional(),
});
export type PathListQuery = z.infer<typeof PathListQuery>;

export const PathList = pageOf(PathSummary);
export type PathList = z.infer<typeof PathList>;
