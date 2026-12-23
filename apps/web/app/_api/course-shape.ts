import {
  COURSE_KINDS,
  Course as ApiCourse,
  CourseCategoryList,
  CourseContent,
  CourseItem,
  CourseList,
  CourseModule,
  CourseModules as ApiCourseModules,
} from '@open-lms/contracts';
import { z } from 'zod';

/** What a course opens when it is of a type this build has never heard of. */
export interface OtherContent {
  kind: 'other';
}

const isKnown = (kind: string): boolean => COURSE_KINDS.some((known) => known === kind);

// An API newer than this build can have more types. One such course must not cost people the list.
const Other = z
  .object({ kind: z.string().refine((kind) => !isKnown(kind)) })
  .transform((): OtherContent => ({ kind: 'other' }));

/** What a course or an item of one opens. */
export const Content = z.union([CourseContent, Other]);

export const Course = ApiCourse.extend({ content: Content.nullable() });
export type Course = z.infer<typeof Course>;

export const CoursePage = CourseList.extend({ items: z.array(Course) });
export type CoursePage = z.infer<typeof CoursePage>;

export const CategoryPage = CourseCategoryList.extend({
  items: z.array(CourseCategoryList.shape.items.element.extend({ courses: z.array(Course) })),
});
export type CategoryPage = z.infer<typeof CategoryPage>;

export type ShownContent = NonNullable<Course['content']>;
export type ShownKind = ShownContent['kind'];

/** What a course is made of, with items of a type this build has never heard of kept in place. */
export const CourseModules = ApiCourseModules.extend({
  modules: z.array(
    CourseModule.extend({ items: z.array(CourseItem.extend({ content: Content })) }),
  ),
});
export type CourseModules = z.infer<typeof CourseModules>;
