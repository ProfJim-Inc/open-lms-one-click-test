import 'server-only';
import {
  CourseProgress,
  Enrolment,
  ReportCourseList,
  type CreateCourseBody,
  type UpdateCourseBody,
} from '@open-lms/contracts';
import { cache } from 'react';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';
import { CategoryPage, Course, CoursePage } from './course-shape';

const COURSES = '/courses';
const one = (id: string): string => `${COURSES}/${encodeURIComponent(id)}`;
const enrolmentOf = (courseId: string, userId: string): string =>
  `${one(courseId)}/enrolments/${encodeURIComponent(userId)}`;

/** One page of courses. `query` is the API's own query string (see the list state). */
export const fetchCourses = (query: string, session?: ApiSession): Promise<ApiResult<CoursePage>> =>
  callAdminApi({ path: `${COURSES}?${query}`, shape: CoursePage }, session);

/** Every category in use with its first courses. Null when it could not be read. */
export const loadCourseCategories = cache(async (): Promise<CategoryPage['items'] | null> => {
  const answer = await callAdminApi({ path: '/course-categories', shape: CategoryPage });
  return answer.ok ? answer.data.items : null;
});

/** The names in use, to offer them in the course form. */
export const loadCategoryNames = async (): Promise<string[]> =>
  ((await loadCourseCategories()) ?? []).flatMap(({ category }) => category ?? []);

export const fetchCourse = (id: string, session?: ApiSession): Promise<ApiResult<Course>> =>
  callAdminApi({ path: one(id), shape: Course }, session);

/** One course for the current request. React caches it, so a page and its title ask once. */
export const loadCourse = cache((id: string): Promise<ApiResult<Course>> => fetchCourse(id));

export const createCourse = (
  body: CreateCourseBody,
  session?: ApiSession,
): Promise<ApiResult<Course>> =>
  callAdminApi({ method: 'POST', path: COURSES, body, shape: Course }, session);

export const updateCourse = (
  id: string,
  changes: UpdateCourseBody,
  session?: ApiSession,
): Promise<ApiResult<Course>> =>
  callAdminApi({ method: 'PATCH', path: one(id), body: changes, shape: Course }, session);

export const setCoursePublished = (
  id: string,
  published: boolean,
  session?: ApiSession,
): Promise<ApiResult<Course>> =>
  callAdminApi(
    { method: 'POST', path: `${one(id)}/${published ? 'publish' : 'unpublish'}`, shape: Course },
    session,
  );

/** Enrols one person. Asking again for someone already enrolled changes nothing. */
export const enrolPerson = (
  courseId: string,
  userId: string,
  session?: ApiSession,
): Promise<ApiResult<Enrolment>> =>
  callAdminApi({ method: 'PUT', path: enrolmentOf(courseId, userId), shape: Enrolment }, session);

/** Takes the course away from one person. What they did stays recorded. */
export const removeEnrolment = (
  courseId: string,
  userId: string,
  session?: ApiSession,
): Promise<ApiResult<Enrolment>> =>
  callAdminApi(
    { method: 'DELETE', path: enrolmentOf(courseId, userId), shape: Enrolment },
    session,
  );

/** The courses a progress reader may report on: id, title and published only. */
export const fetchReportCourses = (
  query: string,
  session?: ApiSession,
): Promise<ApiResult<ReportCourseList>> =>
  callAdminApi({ path: `/progress${COURSES}?${query}`, shape: ReportCourseList }, session);

/** Everyone ever enrolled in a course, oldest first, with how far they are. */
export const fetchCourseLearners = (
  id: string,
  query: string,
  session?: ApiSession,
): Promise<ApiResult<CourseProgress>> =>
  callAdminApi({ path: `/progress${one(id)}/learners?${query}`, shape: CourseProgress }, session);
