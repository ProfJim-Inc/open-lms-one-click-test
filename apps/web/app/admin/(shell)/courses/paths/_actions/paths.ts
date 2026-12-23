import 'server-only';
import {
  AssignmentParams,
  ChangeAssignmentBody,
  CreatePathBody,
  NewAssignmentBody,
  PathParams,
  type PathCourse,
} from '@open-lms/contracts';
import { fetchCourses } from '../../../../../_api/courses';
import {
  changeDue,
  createAssignment,
  createPath,
  deleteAssignment,
  deletePath,
  fetchPath,
  setPathCourses,
  updatePath,
} from '../../../../../_api/learning-paths';
import type { ApiFailure } from '../../../../../_api/admin-call';
import { failureOf, type Failure } from '../../_actions/outcome';
import { parseListState, toApiQuery } from '../../_list/list-state';
import { changedOrder, OrderChange } from './course-order';

export type SavePathResult =
  { kind: 'saved'; id: string } | { kind: 'invalid'; fields: string[] } | Failure;
export type DeletePathResult = { kind: 'done' } | Failure;
export type OrderResult =
  | { kind: 'saved'; courses: PathCourse[] }
  | { kind: 'full' }
  /** The path is given to people, and this person may not enroll them. */
  | { kind: 'given' }
  | { kind: 'course_gone' }
  | Failure;
/** `past`: the date has passed. `created` is false when they had the path already. */
export type AssignPathResult =
  { kind: 'assigned'; created: boolean } | { kind: 'past' } | { kind: 'target_gone' } | Failure;
export type ChangeDueResult = { kind: 'done' } | { kind: 'past' } | Failure;
export type FindCoursesResult =
  { kind: 'courses'; courses: PathCourse[]; next: string | null } | Failure;

const BROKEN = { kind: 'failed', requestId: null } as const;
const DUE_AT = 'body.due.at';

function invalidOf(failure: ApiFailure): { kind: 'invalid'; fields: string[] } | Failure {
  return failure.kind === 'invalid'
    ? { kind: 'invalid', fields: failure.paths.map((path) => path.replace(/^body\./, '')) }
    : failureOf(failure);
}

/** Makes a path, or changes the name and description of the one with `id`. */
export async function savePath(id: unknown, values: unknown): Promise<SavePathResult> {
  const body = CreatePathBody.required().safeParse(values);
  if (!body.success) {
    return { kind: 'invalid', fields: body.error.issues.map(({ path }) => String(path[0])) };
  }
  if (id === null) {
    const answer = await createPath(body.data);
    return answer.ok ? { kind: 'saved', id: answer.data.id } : invalidOf(answer);
  }
  const params = PathParams.safeParse({ pathId: id });
  if (!params.success) {
    return BROKEN;
  }
  const answer = await updatePath(params.data.pathId, body.data);
  return answer.ok ? { kind: 'saved', id: answer.data.id } : invalidOf(answer);
}

export async function removePath(id: unknown): Promise<DeletePathResult> {
  const params = PathParams.safeParse({ pathId: id });
  if (!params.success) {
    return BROKEN;
  }
  const answer = await deletePath(params.data.pathId);
  return answer.ok ? { kind: 'done' } : failureOf(answer);
}

function orderRefused(failure: ApiFailure): OrderResult {
  // The path was just read, so what is missing is a course, and what is refused is the enrolling.
  switch (failure.kind) {
    case 'not_found':
      return { kind: 'course_gone' };
    case 'forbidden':
      return { kind: 'given' };
    default:
      return failureOf(failure);
  }
}

/**
 * Makes one change to a path's courses. The API takes the whole list, so the list is read again
 * first: what someone else changed since this page was drawn stays.
 */
export async function changeOrder(id: unknown, change: unknown): Promise<OrderResult> {
  const params = PathParams.safeParse({ pathId: id });
  const asked = OrderChange.safeParse(change);
  if (!params.success || !asked.success) {
    return BROKEN;
  }
  const { pathId } = params.data;
  const path = await fetchPath(pathId);
  if (!path.ok) {
    return failureOf(path);
  }
  const next = changedOrder(
    path.data.courses.map((course) => course.id),
    asked.data,
  );
  if (next === null) {
    return { kind: 'full' };
  }
  const answer = await setPathCourses(pathId, next);
  return answer.ok ? { kind: 'saved', courses: answer.data.courses } : orderRefused(answer);
}

/** One page of courses to add, by part of a title. */
export async function findCourses(q: unknown, after: unknown): Promise<FindCoursesResult> {
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  const answer = await fetchCourses(toApiQuery(parseListState({ q: text(q), after: text(after) })));
  return answer.ok
    ? {
        kind: 'courses',
        courses: answer.data.items.map(({ id, title, published }) => ({ id, title, published })),
        next: answer.data.nextCursor,
      }
    : failureOf(answer);
}

const isPast = (failure: ApiFailure): boolean =>
  failure.kind === 'invalid' && failure.paths.includes(DUE_AT);

/** Gives the path to a person, a group, a unit or everyone. */
export async function assignPath(id: unknown, body: unknown): Promise<AssignPathResult> {
  const params = PathParams.safeParse({ pathId: id });
  const given = NewAssignmentBody.safeParse(body);
  if (!params.success || !given.success) {
    return BROKEN;
  }
  const answer = await createAssignment(params.data.pathId, given.data);
  if (answer.ok) {
    return { kind: 'assigned', created: answer.data.created };
  }
  if (isPast(answer)) {
    return { kind: 'past' };
  }
  return answer.kind === 'not_found' ? { kind: 'target_gone' } : failureOf(answer);
}

/** A new due date for everyone the assignment covers. */
export async function changeDueDate(
  pathId: unknown,
  assignmentId: unknown,
  due: unknown,
): Promise<ChangeDueResult> {
  const params = AssignmentParams.safeParse({ pathId, assignmentId });
  const body = ChangeAssignmentBody.safeParse({ due });
  if (!params.success || !body.success) {
    return BROKEN;
  }
  const answer = await changeDue(params.data.pathId, params.data.assignmentId, body.data.due);
  if (answer.ok) {
    return { kind: 'done' };
  }
  return isPast(answer) ? { kind: 'past' } : failureOf(answer);
}

export async function unassignPath(
  pathId: unknown,
  assignmentId: unknown,
): Promise<DeletePathResult> {
  const params = AssignmentParams.safeParse({ pathId, assignmentId });
  if (!params.success) {
    return BROKEN;
  }
  const answer = await deleteAssignment(params.data.pathId, params.data.assignmentId);
  return answer.ok ? { kind: 'done' } : failureOf(answer);
}
