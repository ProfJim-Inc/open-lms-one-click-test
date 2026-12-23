import 'server-only';
import type { ContextField, Permission } from '@open-lms/contracts';
import { fetchContextPolicy } from '../../../../_api/context-policy';
import type { Course } from '../../../../_api/course-shape';
import { problemOf, type ListProblem } from '../../../_list/problem';
import { loadCourseView } from '../_course/load';
import { AI_KINDS, type AiKind } from './copy';

/** One coach or roleplay and what it may read about a learner. */
export interface AiItem {
  id: string;
  title: string;
  kind: AiKind;
  allowed: ContextField[];
}

export type MayReadView =
  | { kind: 'item'; item: AiItem }
  /** No such course, or one that is told nothing about a learner. */
  | { kind: 'missing' }
  | { kind: 'problem'; problem: ListProblem };

/** The permission the API asks for. The courses pages themselves need `courses.manage`. */
const DECIDES: Permission = 'context.manage';
export const mayDecide = (permissions: readonly Permission[]): boolean =>
  permissions.includes(DECIDES);

async function mayReadOf(course: Course): Promise<MayReadView> {
  const kind = AI_KINDS.find((one) => one === course.content?.kind);
  if (!kind) {
    return { kind: 'missing' };
  }
  const { id, title } = course;
  const policy = await fetchContextPolicy(id);
  return policy.ok
    ? { kind: 'item', item: { id, title, kind, allowed: policy.data.allowedFields } }
    : { kind: 'problem', problem: problemOf(policy) };
}

/** For the course's own page. Null where there is nothing to decide, or not by this person. */
export async function loadMayRead(
  course: Course,
  permissions: readonly Permission[],
): Promise<MayReadView | null> {
  if (!mayDecide(permissions)) {
    return null;
  }
  const view = await mayReadOf(course);
  return view.kind === 'missing' ? null : view;
}

/** For the page with the switches: the course at this address and what it may read. */
export async function loadMayReadPage(rawId: unknown): Promise<MayReadView> {
  const view = await loadCourseView(rawId);
  return view.kind === 'course' ? mayReadOf(view.course) : view;
}
