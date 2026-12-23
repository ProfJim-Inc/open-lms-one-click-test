import {
  CourseKind,
  MyCourse as ApiMyCourse,
  MyCourseList as ApiMyCourseList,
} from '@open-lms/contracts';
import { z } from 'zod';

export const isKnownKind = (kind: string): boolean => CourseKind.safeParse(kind).success;

// An API newer than this build can have more types, each with its own way to be completed. One
// such course must not cost people the list of all the others.
const NewerCourse = ApiMyCourse.shape.course.extend({
  kind: z
    .string()
    .refine((kind) => !isKnownKind(kind))
    .transform(() => 'other' as const),
  completion: z.unknown().transform(() => null),
});

/** A course of the signed-in person, also when it is of a type this build has never heard of. */
export const MyCourse = ApiMyCourse.extend({
  course: z.union([ApiMyCourse.shape.course, NewerCourse]),
});
export type MyCourse = z.infer<typeof MyCourse>;

export const MyCourseList = ApiMyCourseList.extend({ items: z.array(MyCourse) });
export type MyCourseList = z.infer<typeof MyCourseList>;

export type MyCourseKind = NonNullable<MyCourse['course']['kind']>;
