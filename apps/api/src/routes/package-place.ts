import { type CourseModules, MAX_COURSE_ITEMS, MAX_MODULE_ITEMS } from '@open-lms/contracts';
import {
  type Database,
  findCourse,
  findCourseModules,
  type PackageTarget,
  type PlaceRefusal,
} from '@open-lms/db';
import { ApiError } from '../errors.js';
import { toCourseModules } from './course-modules.js';
import { noSuchCourse } from './course-shapes.js';
import { refusedChange } from './courses.js';

/** Where an upload goes. Without a target, to a course that keeps its own content. */
export interface Place {
  courseId: string;
  target?: PackageTarget;
}

const REFUSED = {
  no_place: () => new ApiError('not_found', 'There is no such module or item in this course'),
  not_divided: () => new ApiError('conflict', 'Save this course with its modules first'),
  module_full: () =>
    new ApiError('module_full', `A module holds at most ${MAX_MODULE_ITEMS} items`),
  course_full: () =>
    new ApiError('course_full', `A course holds at most ${MAX_COURSE_ITEMS} items`),
};

export const refusedPlace = (status: PlaceRefusal): ApiError =>
  status in REFUSED
    ? REFUSED[status as keyof typeof REFUSED]()
    : refusedChange(status as Exclude<PlaceRefusal, keyof typeof REFUSED>);

/** The course as its modules, for an answer. */
export async function modulesNow(
  db: Database,
  organisationId: string,
  courseId: string,
): Promise<CourseModules> {
  const found = await findCourseModules(db, organisationId, courseId);
  if (!found) {
    throw noSuchCourse();
  }
  return toCourseModules(db, organisationId, found);
}

/** Asked before an upload is read: nobody waits for one that has nowhere to go. */
export async function assertPlace(
  db: Database,
  organisationId: string,
  { courseId, target }: Place,
): Promise<void> {
  if (!target) {
    if (!(await findCourse(db, organisationId, courseId))) {
      throw noSuchCourse();
    }
    return;
  }
  const { modules } = await modulesNow(db, organisationId, courseId);
  if ('itemId' in target) {
    if (!modules.some(({ items }) => items.some(({ id }) => id === target.itemId))) {
      throw refusedPlace('no_place');
    }
    return;
  }
  const module = modules.find(({ id }) => id === target.moduleId);
  if (!module) {
    throw refusedPlace('no_place');
  }
  if (module.title === null) {
    throw refusedPlace('not_divided');
  }
}
