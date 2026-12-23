import { z } from 'zod';
import { ContentUrl, CourseContent, CourseContentInput, CourseKind } from './content.js';
import { pageOf, PageQuery } from './paging.js';

export const MAX_TITLE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 5000;
export const MAX_SEARCH_LENGTH = 100;
export const MAX_CATEGORY_LENGTH = 60;

const LINE_BREAKS = new Set([0x09, 0x0a, 0x0d]);

// A NUL cannot be stored, and other control characters have no place in a text.
function hasControl(value: string, allowLineBreaks: boolean): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    const control = code < 0x20 || code === 0x7f;
    if (control && !(allowLineBreaks && LINE_BREAKS.has(code))) {
      return true;
    }
  }
  return false;
}

export const oneLine = (value: string): boolean => !hasControl(value, false);
export const NO_CONTROL = 'Control characters are not allowed';

export const Title = z.string().trim().min(1).max(MAX_TITLE_LENGTH).refine(oneLine, NO_CONTROL);
export const Description = z
  .string()
  .trim()
  .max(MAX_DESCRIPTION_LENGTH)
  .refine((value) => !hasControl(value, true), NO_CONTROL)
  .nullable();
// What the course is filed under: a subject, or a department. Empty is the same as none.
const Category = z.string().trim().max(MAX_CATEGORY_LENGTH).refine(oneLine, NO_CONTROL);
const Timestamp = z.iso.datetime();
/** A picture on another site, held to the rule of a content address. Null means none. */
const ThumbnailUrl = ContentUrl.nullable();

export const CourseParams = z.object({ courseId: z.guid() });
export type CourseParams = z.infer<typeof CourseParams>;

/** A course can be created with a title alone; it cannot be published until it has content. */
export const CreateCourseBody = z.strictObject({
  title: Title,
  description: Description.optional(),
  category: Category.nullable().optional(),
  content: CourseContentInput.optional(),
  thumbnailUrl: ThumbnailUrl.optional(),
});
export type CreateCourseBody = z.infer<typeof CreateCourseBody>;

/** Only the fields sent change. `content` is replaced as a whole. */
export const UpdateCourseBody = z
  .strictObject({
    title: Title.optional(),
    description: Description.optional(),
    category: Category.nullable().optional(),
    content: CourseContentInput.optional(),
    thumbnailUrl: ThumbnailUrl.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), 'Nothing to change');
export type UpdateCourseBody = z.infer<typeof UpdateCourseBody>;

/** How many modules a course is made of, and how many items they hold together. */
export const ModuleCounts = z.object({ modules: z.int().min(0), items: z.int().min(0) });
export type ModuleCounts = z.infer<typeof ModuleCounts>;

export const Course = z.object({
  id: z.guid(),
  title: z.string(),
  description: z.string().nullable(),
  category: z.string().nullable(),
  published: z.boolean(),
  content: CourseContent.nullable(),
  thumbnailUrl: z.string().nullable(),
  /** Left out unless the course is made of modules. Its `content` is then null. */
  moduleCounts: ModuleCounts.optional(),
  createdAt: Timestamp,
  updatedAt: Timestamp,
});
export type Course = z.infer<typeof Course>;

export const CourseListQuery = PageQuery.extend({
  search: z.string().trim().min(1).max(MAX_SEARCH_LENGTH).refine(oneLine, NO_CONTROL).optional(),
  published: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  kind: CourseKind.optional(),
  /** In any letter case. Empty asks for the courses that have none. */
  category: Category.optional(),
});
export type CourseListQuery = z.infer<typeof CourseListQuery>;

export const CourseList = pageOf(Course);
export type CourseList = z.infer<typeof CourseList>;

/** How many courses a section holds: one row on a wide screen, two on a phone. */
export const SECTION_COURSES = 4;

/** Every category in use, with its first courses. Last, under null, the courses without one. */
export const CourseCategoryList = z.object({
  items: z.array(
    z.object({
      category: z.string().nullable(),
      count: z.int().min(1),
      courses: z.array(Course).max(SECTION_COURSES),
    }),
  ),
});
export type CourseCategoryList = z.infer<typeof CourseCategoryList>;

export const DeletedCourse = z.object({ id: z.guid() });
export type DeletedCourse = z.infer<typeof DeletedCourse>;
