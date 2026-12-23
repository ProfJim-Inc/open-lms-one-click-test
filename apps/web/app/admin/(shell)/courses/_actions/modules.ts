import 'server-only';
import { CourseParams, MAX_SEARCH_LENGTH, SaveModulesBody } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { fetchModules, saveModules, type ModulesResult } from '../../../../_api/course-modules';
import type { CourseModules } from '../../../../_api/course-shape';
import { fetchCourses } from '../../../../_api/courses';
import { coursePath } from '../_course/model';
import { COURSES_PATH } from '../_list/list-state';
import { failureOf, type Failure } from './outcome';

export type ModulesAnswer =
  | { kind: 'modules'; modules: CourseModules }
  /** Someone else changed them since they were read. Nothing was saved. */
  | { kind: 'modules_changed' }
  | Failure;

export type FoundResult = { kind: 'found'; id: string | null } | Failure;

const BROKEN = { kind: 'failed', requestId: null } as const;

const PLACE = /\bmodules\.(\d+)\.items\.(\d+)\./;

/** What the item at this place of a save is called. */
function titleAt(path: string, sent: SaveModulesBody | undefined): string | null {
  const [, module, item] = PLACE.exec(path) ?? [];
  return sent?.modules[Number(module)]?.items[Number(item)]?.title ?? null;
}

function answerOf(result: ModulesResult, sent?: SaveModulesBody): ModulesAnswer {
  if (result.ok) {
    return { kind: 'modules', modules: result.data };
  }
  if (result.kind === 'not_in_library') {
    return { kind: result.kind, title: titleAt(result.path, sent) };
  }
  return result.kind === 'modules_changed' ? { kind: result.kind } : failureOf(result);
}

export async function readCourseModules(id: unknown): Promise<ModulesAnswer> {
  const params = CourseParams.safeParse({ courseId: id });
  return params.success ? answerOf(await fetchModules(params.data.courseId)) : BROKEN;
}

/** Saves what a course is made of, all of it at once. */
export async function saveCourseModules(id: unknown, input: unknown): Promise<ModulesAnswer> {
  const params = CourseParams.safeParse({ courseId: id });
  const body = SaveModulesBody.safeParse(input);
  if (!params.success) {
    return BROKEN;
  }
  if (!body.success) {
    // Two people's changes together can be more than a course may hold.
    return { kind: 'conflict' };
  }
  const { courseId } = params.data;
  const answer = answerOf(await saveModules(courseId, body.data), body.data);
  if (answer.kind === 'modules') {
    revalidatePath(COURSES_PATH);
    revalidatePath(coursePath(courseId));
  }
  return answer;
}

const MINUTE_MS = 60 * 1000;
const Age = z.number().min(0);
/** As many as the API gives in one page. */
const PAGE = 100;

/**
 * The course that a save made when its answer never came: a draft of that name with nothing in it,
 * never touched, and not older than that save, which was sent `age` milliseconds ago. Null when
 * there is none.
 */
export async function findUnanswered(title: unknown, age: unknown): Promise<FoundResult> {
  const sentAgo = Age.safeParse(age);
  if (typeof title !== 'string' || title.trim() === '' || !sentAgo.success) {
    return BROKEN;
  }
  const name = title.trim();
  const query = new URLSearchParams({
    search: name.slice(0, MAX_SEARCH_LENGTH).trim(),
    published: 'false',
    limit: String(PAGE),
  });
  const answer = await fetchCourses(String(query));
  if (!answer.ok) {
    return failureOf(answer);
  }
  const since = Date.now() - sentAgo.data - MINUTE_MS;
  const found = answer.data.items.find(
    (course) =>
      course.title === name &&
      !course.published &&
      course.content === null &&
      course.moduleCounts === undefined &&
      course.createdAt === course.updatedAt &&
      Date.parse(course.createdAt) > since,
  );
  return { kind: 'found', id: found?.id ?? null };
}
