import 'server-only';
import { cache } from 'react';
import type { ApiFailure, FailureCode } from '../../_api/call';
import { readMyCourse, readMyOutline } from '../../_api/learning';
import type { CourseStateKind } from '../_ui/state-copy';

/** The course of a page, read once for both the page and its browser-tab title. */
export const readCourseOnce = cache((courseId: string) => readMyCourse(courseId));

export const readOutlineOnce = cache((courseId: string) => readMyOutline(courseId));

const COURSE_STATES: Partial<Record<FailureCode, CourseStateKind>> = {
  not_found: 'course_not_found',
  not_enrolled: 'not_enrolled',
  course_not_published: 'course_unavailable',
};

/** Why this course cannot be shown, when the reason is about the course and not the person. */
export const courseStateOf = (failure: ApiFailure): CourseStateKind | null =>
  COURSE_STATES[failure.code] ?? null;
