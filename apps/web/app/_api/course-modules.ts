import 'server-only';
import type { SaveModulesBody } from '@open-lms/contracts';
import { reasonOf, type ApiFailure, type ApiSession } from './admin-call';
import { callApi, type ApiCall } from './call';
import { CourseModules } from './course-shape';

export type ModulesResult =
  | { ok: true; data: CourseModules }
  /** Someone else changed the modules since they were read. Nothing was saved. */
  | { ok: false; kind: 'modules_changed' }
  /** The library no longer offers something that was picked from it. `path` says where it is sent. */
  | { ok: false; kind: 'not_in_library'; path: string }
  | ({ ok: false } & ApiFailure);

const CONFLICT = 409;
const pathOf = (courseId: string): string => `/courses/${encodeURIComponent(courseId)}/modules`;

async function call(
  request: ApiCall<CourseModules>,
  session: ApiSession | undefined,
): Promise<ModulesResult> {
  const answer = await callApi(request, session);
  if (answer.ok) {
    return answer;
  }
  const { failure } = answer;
  if (failure.status === CONFLICT && failure.code === 'modules_changed') {
    return { ok: false, kind: 'modules_changed' };
  }
  if (failure.status === CONFLICT && failure.code === 'library_item_unavailable') {
    return { ok: false, kind: 'not_in_library', path: failure.paths?.[0] ?? '' };
  }
  return { ok: false, ...reasonOf(failure, request.method) };
}

/** What a course is made of. One that was never divided answers as one module without a name. */
export const fetchModules = (courseId: string, session?: ApiSession): Promise<ModulesResult> =>
  call({ method: 'GET', path: pathOf(courseId), shape: CourseModules }, session);

/** Saves the whole list. Items left out are removed. */
export const saveModules = (
  courseId: string,
  body: SaveModulesBody,
  session?: ApiSession,
): Promise<ModulesResult> =>
  call({ method: 'PUT', path: pathOf(courseId), body, shape: CourseModules }, session);
