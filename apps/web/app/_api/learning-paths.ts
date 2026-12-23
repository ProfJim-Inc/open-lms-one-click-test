import 'server-only';
import {
  Assignment,
  AssignmentSaved,
  AssignmentsPage,
  LearningPath,
  PathLearners,
  PathList,
  PathReport,
  ReportedPaths,
  type CreatePathBody,
  type DueDate,
  type NewAssignmentBody,
  type UpdatePathBody,
} from '@open-lms/contracts';
import { z } from 'zod';
import { callAdminApi, type ApiResult, type ApiSession } from './admin-call';

const PATHS = '/learning-paths';
const REPORTS = `/progress${PATHS}`;
const one = (id: string): string => `${PATHS}/${encodeURIComponent(id)}`;
const assignmentsOf = (id: string): string => `${one(id)}/assignments`;
const assignmentOf = (id: string, assignmentId: string): string =>
  `${assignmentsOf(id)}/${encodeURIComponent(assignmentId)}`;

/** One page of paths. `query` is the API's own query string. */
export const fetchPaths = (query: string, session?: ApiSession): Promise<ApiResult<PathList>> =>
  callAdminApi({ path: `${PATHS}?${query}`, shape: PathList }, session);

export const fetchPath = (id: string, session?: ApiSession): Promise<ApiResult<LearningPath>> =>
  callAdminApi({ path: one(id), shape: LearningPath }, session);

export const createPath = (
  body: CreatePathBody,
  session?: ApiSession,
): Promise<ApiResult<LearningPath>> =>
  callAdminApi({ method: 'POST', path: PATHS, body, shape: LearningPath }, session);

export const updatePath = (
  id: string,
  body: UpdatePathBody,
  session?: ApiSession,
): Promise<ApiResult<LearningPath>> =>
  callAdminApi({ method: 'PATCH', path: one(id), body, shape: LearningPath }, session);

/** Refused while the path is given to anyone. */
export const deletePath = (id: string, session?: ApiSession): Promise<ApiResult<null>> =>
  callAdminApi({ method: 'DELETE', path: one(id), shape: z.null() }, session);

/** Sets the whole list, in order. Everyone on the path gets what comes in and loses what goes. */
export const setPathCourses = (
  id: string,
  courseIds: readonly string[],
  session?: ApiSession,
): Promise<ApiResult<LearningPath>> =>
  callAdminApi(
    { method: 'PUT', path: `${one(id)}/courses`, body: { courseIds }, shape: LearningPath },
    session,
  );

/** One page of who a path is given to, oldest first. */
export const fetchAssignments = (
  id: string,
  query: string,
  session?: ApiSession,
): Promise<ApiResult<AssignmentsPage>> =>
  callAdminApi({ path: `${assignmentsOf(id)}?${query}`, shape: AssignmentsPage }, session);

/** Gives the path. Asking again with the same due date changes nothing. */
export const createAssignment = (
  id: string,
  body: NewAssignmentBody,
  session?: ApiSession,
): Promise<ApiResult<AssignmentSaved>> =>
  callAdminApi({ method: 'POST', path: assignmentsOf(id), body, shape: AssignmentSaved }, session);

export const changeDue = (
  id: string,
  assignmentId: string,
  due: DueDate,
  session?: ApiSession,
): Promise<ApiResult<Assignment>> =>
  callAdminApi(
    { method: 'PATCH', path: assignmentOf(id, assignmentId), body: { due }, shape: Assignment },
    session,
  );

/** Takes the path from those only this assignment gave it to. What they did stays recorded. */
export const deleteAssignment = (
  id: string,
  assignmentId: string,
  session?: ApiSession,
): Promise<ApiResult<null>> =>
  callAdminApi(
    { method: 'DELETE', path: assignmentOf(id, assignmentId), shape: z.null() },
    session,
  );

/** The paths a progress reader may report on: id and title only. */
export const fetchReportedPaths = (
  query: string,
  session?: ApiSession,
): Promise<ApiResult<ReportedPaths>> =>
  callAdminApi({ path: `${REPORTS}?${query}`, shape: ReportedPaths }, session);

/** How many people are on a path, how many finished it and how many are late now. */
export const fetchPathReport = (id: string, session?: ApiSession): Promise<ApiResult<PathReport>> =>
  callAdminApi({ path: `${REPORTS}/${encodeURIComponent(id)}`, shape: PathReport }, session);

/** One page of the people on a path; with `status=overdue` only those who are late. */
export const fetchPathLearners = (
  id: string,
  query: string,
  session?: ApiSession,
): Promise<ApiResult<PathLearners>> =>
  callAdminApi(
    { path: `${REPORTS}/${encodeURIComponent(id)}/learners?${query}`, shape: PathLearners },
    session,
  );
