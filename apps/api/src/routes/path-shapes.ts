import { z } from 'zod';
import {
  type Assignment,
  type LearningPath,
  type MyPath,
  type PathStanding,
  type PathSummary,
} from '@open-lms/contracts';
import {
  type AssignmentRecord,
  type MyPathRow,
  type PathRecord,
  type PathWithCourses,
  type StandingRow,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { EnrolmentListKey, iso } from './course-shapes.js';

export const noSuchPath = () => new ApiError('not_found', 'There is no such learning path');

export const toSummary = (path: PathRecord): PathSummary => ({
  ...path,
  createdAt: iso(path.createdAt),
  updatedAt: iso(path.updatedAt),
});

export const toPath = (path: PathWithCourses): LearningPath => ({
  ...toSummary(path),
  courses: path.courses,
});

export const toAssignment = (assignment: AssignmentRecord): Assignment => ({
  ...assignment,
  createdAt: iso(assignment.createdAt),
});

// The queries answer times as text to the microsecond; the API speaks in milliseconds.
export const isoText = (text: string | null): string | null =>
  text === null ? null : new Date(text).toISOString();

export const toStanding = (row: StandingRow): PathStanding => ({
  assignedAt: iso(new Date(row.assignedAt)),
  dueAt: isoText(row.dueAt),
  overdue: row.overdue,
  completedCourses: row.completedCourses,
  totalCourses: row.totalCourses,
  completedAt: isoText(row.completedAt),
});

export const toMyPath = (row: MyPathRow): MyPath => ({
  ...toStanding(row),
  id: row.id,
  title: row.title,
  description: row.description,
  nextCourse: row.nextCourse,
});

/** Where a page ordered by due date starts. `infinity` stands for no due date, which comes last. */
export const DueListKey = z.strictObject({
  due: z.union([z.literal('infinity'), EnrolmentListKey.shape.at]),
  id: z.guid(),
});
