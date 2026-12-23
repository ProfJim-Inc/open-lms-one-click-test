import type { CourseModules } from '../../../../_api/course-shape';
import {
  addCourseAction,
  changeCourseAction,
  findUnansweredAction,
  readModulesAction,
  saveModulesAction,
} from '../_actions/actions';
import type { SaveResult } from '../_actions/change';
import type { FoundResult } from '../_actions/modules';
import type { Failure } from '../_actions/outcome';
import type { FieldErrors, FormValues } from '../_form/course-form';
import { asNew, isStored, type Edit } from '../_modules/edit';
import type { Clashes } from '../_modules/merge';
import { saveEdit } from '../_modules/save-edit';
import type { KeptCourseState } from './useKeptCourse';

export interface CourseToSave extends Omit<KeptCourseState, 'restored' | 'startAgain' | 'forget'> {
  values: FormValues;
  edit: Edit;
}

export type CourseEnd =
  | { kind: 'saved'; id: string; modules: CourseModules | null }
  | { kind: 'invalid'; errors: FieldErrors }
  /** Someone else changed the course in between. Nothing of this side is lost, or saved yet. */
  | { kind: 'merged'; clashes: Clashes }
  /** `made`: the course is there, and only what is in it is not saved. */
  | { kind: 'refused'; failure: Failure; made: boolean };

const LOST = { kind: 'unreachable' } as const;
/** The course has its name and description here. What it opens is in its modules. */
const RULES = { contentOptional: true, contentFixed: true } as const;

const isRefusal = ({ kind }: SaveResult): boolean =>
  ['invalid', 'conflict', 'forbidden', 'signed_out'].includes(kind);

type Made = { id: string; isNew: boolean } | Exclude<SaveResult, { kind: 'saved' }>;

/** The course a save made when its answer never came, so that it is not made twice. */
async function madeBefore(course: CourseToSave): Promise<string | null | Failure> {
  if (course.courseId !== null || course.sent === null) {
    return course.courseId;
  }
  const { title, at } = course.sent;
  const result = await findUnansweredAction(title, Date.now() - at).catch((): FoundResult => LOST);
  return result.kind === 'found' ? result.id : result;
}

/** The course to put the modules in: the one from an earlier try, or a new one. */
async function makeCourse(course: CourseToSave): Promise<Made> {
  const before = await madeBefore(course);
  if (typeof before === 'string') {
    course.markMade(before);
    return { id: before, isNew: false };
  }
  if (before !== null) {
    return before;
  }
  course.markSent(course.values.title.trim());
  const result = await addCourseAction(course.values).catch((): SaveResult => LOST);
  if (result.kind === 'saved') {
    course.markMade(result.id);
    return { id: result.id, isNew: true };
  }
  if (isRefusal(result)) {
    course.markRefused();
  }
  return result;
}

/** The name and the description may have changed since the course was made. */
async function saveDetails(id: string, course: CourseToSave): Promise<CourseEnd | null> {
  const input = { values: course.values, rules: RULES };
  const result = await changeCourseAction(id, input).catch((): SaveResult => LOST);
  if (result.kind === 'saved') {
    return null;
  }
  if (result.kind === 'invalid') {
    return result;
  }
  const isGone = result.kind === 'gone';
  if (isGone) {
    course.markMade(null);
    course.markEdit(asNew(course.edit));
  }
  return { kind: 'refused', failure: result, made: !isGone };
}

async function saveContent(id: string, course: CourseToSave): Promise<CourseEnd> {
  const end = await saveEdit({
    courseId: id,
    edit: course.edit,
    onSend: course.markEdit,
    read: readModulesAction,
    save: saveModulesAction,
  });
  if (end.kind === 'saved') {
    return { kind: 'saved', id, modules: end.modules };
  }
  course.markEdit(end.edit);
  return end.kind === 'merged'
    ? { kind: 'merged', clashes: end.clashes }
    : { kind: 'refused', failure: end.failure, made: true };
}

/**
 * Makes the course, then puts its modules in. After a failure it goes on where it stopped, with
 * the same course: trying again never makes a second one.
 */
export async function saveCourse(course: CourseToSave, hasContent: boolean): Promise<CourseEnd> {
  const made = await makeCourse(course);
  if (!('id' in made)) {
    return made.kind === 'invalid' ? made : { kind: 'refused', failure: made, made: false };
  }
  const refused = made.isNew ? null : await saveDetails(made.id, course);
  if (refused) {
    return refused;
  }
  return hasContent && !isStored(course.edit)
    ? saveContent(made.id, course)
    : { kind: 'saved', id: made.id, modules: null };
}
