import 'server-only';
import { CourseParams, LinkCompletionRule, LtiToolParams } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import {
  createCourse,
  fetchCourse,
  setCoursePublished,
  updateCourse,
} from '../../../../_api/courses';
import { coursePath, stateOf, type CourseState } from '../_course/model';
import {
  checkForm,
  errorsOfPaths,
  FORM_KINDS,
  rulesOf,
  type FieldErrors,
  type FormValues,
} from '../_form/course-form';
import { COURSES_PATH } from '../_list/list-state';
import { failureOf, type Failure } from './outcome';

export type SaveResult =
  { kind: 'saved'; id: string } | { kind: 'invalid'; errors: FieldErrors } | Failure;

export type PublishResult = { kind: 'done'; state: CourseState } | Failure;

const Text = z.string().max(20_000);
// A server action can be called with anything, so what arrives is read like any other input.
const Values = z.strictObject({
  title: Text,
  description: Text,
  category: Text,
  url: Text,
  kind: z.enum(FORM_KINDS),
  completionRule: LinkCompletionRule,
  minutes: Text,
  seconds: Text,
  percent: Text,
});
const Rules = z.strictObject({
  needsLength: z.boolean().optional(),
  contentOptional: z.boolean().optional(),
  keepsFile: z.boolean().optional(),
  contentFixed: z.boolean().optional(),
});
const SaveInput = z.strictObject({ values: Values, rules: Rules });
const BROKEN = { kind: 'failed', requestId: null } as const;

function done(id: string): SaveResult {
  revalidatePath(COURSES_PATH);
  revalidatePath(coursePath(id));
  return { kind: 'saved', id };
}

/** Creates a course from the form, as a draft. It may have nothing to open yet. */
export async function addCourse(input: unknown): Promise<SaveResult> {
  const values = Values.safeParse(input);
  if (!values.success) {
    return BROKEN;
  }
  const checked = checkForm(values.data, { contentOptional: true });
  if (!checked.ok) {
    return { kind: 'invalid', errors: checked.errors };
  }
  const answer = await createCourse(checked.body);
  if (answer.ok) {
    return done(answer.data.id);
  }
  return answer.kind === 'invalid'
    ? { kind: 'invalid', errors: errorsOfPaths(answer.paths) }
    : failureOf(answer);
}

/** Creates a course that opens an outside tool, as a draft. A tool that is gone is a `conflict`. */
export async function addToolCourse(input: unknown, tool: unknown): Promise<SaveResult> {
  const values = Values.safeParse(input);
  const params = LtiToolParams.safeParse({ toolId: tool });
  if (!values.success || !params.success) {
    return BROKEN;
  }
  const checked = checkForm(values.data, { contentFixed: true });
  if (!checked.ok) {
    return { kind: 'invalid', errors: checked.errors };
  }
  const content = { kind: 'lti', toolId: params.data.toolId } as const;
  const answer = await createCourse({ ...checked.body, content });
  if (answer.ok) {
    return done(answer.data.id);
  }
  if (answer.kind !== 'invalid') {
    return failureOf(answer);
  }
  return answer.paths.some((path) => path.includes('content'))
    ? { kind: 'conflict' }
    : { kind: 'invalid', errors: errorsOfPaths(answer.paths) };
}

/**
 * Why content must not be sent. A form that was opened before the course became a coach or got
 * a package still holds a link, and saving that would replace what the course opens now.
 */
async function contentRefused(id: string): Promise<Failure | null> {
  const now = await fetchCourse(id);
  if (!now.ok) {
    return failureOf(now);
  }
  return rulesOf(now.data).contentFixed ? { kind: 'conflict' } : null;
}

/**
 * Changes a course's title, description and content. A refusal (409) means people started it, so
 * its kind is fixed, or that it was published meanwhile and now needs its video's length.
 */
export async function changeCourse(id: unknown, input: unknown): Promise<SaveResult> {
  const params = CourseParams.safeParse({ courseId: id });
  const given = SaveInput.safeParse(input);
  if (!params.success || !given.success) {
    return BROKEN;
  }
  const checked = checkForm(given.data.values as FormValues, given.data.rules);
  if (!checked.ok) {
    return { kind: 'invalid', errors: checked.errors };
  }
  const { title, description, category, content } = checked.body;
  const refused = content === undefined ? null : await contentRefused(params.data.courseId);
  if (refused) {
    return refused;
  }
  const answer = await updateCourse(params.data.courseId, {
    title,
    description,
    category,
    content,
  });
  if (answer.ok) {
    return done(answer.data.id);
  }
  return answer.kind === 'invalid'
    ? { kind: 'invalid', errors: errorsOfPaths(answer.paths) }
    : failureOf(answer);
}

/** Publishes or unpublishes. Unpublishing keeps what learners did. */
export async function publishCourse(id: unknown, published: unknown): Promise<PublishResult> {
  const params = CourseParams.safeParse({ courseId: id });
  if (!params.success || typeof published !== 'boolean') {
    return BROKEN;
  }
  const answer = await setCoursePublished(params.data.courseId, published);
  if (!answer.ok) {
    return failureOf(answer);
  }
  done(answer.data.id);
  return { kind: 'done', state: stateOf(answer.data) };
}
