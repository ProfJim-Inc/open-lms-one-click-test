import { EMPTY_FORM, type FormValues } from '../_form/course-form';
import { forgetKeptCourse, readKeptCourse } from '../_new/kept-course';

/**
 * The name and details typed for a new course that has nothing in it and was never sent. Null for
 * any other: making a course from a tool must not take away what is in a new course.
 */
export function carriedFrom(owner: string): FormValues | null {
  const kept = readKeptCourse(owner);
  if (
    !kept ||
    kept.sent ||
    kept.courseId ||
    kept.edit.draft.some(({ items }) => items.length > 0)
  ) {
    return null;
  }
  const { title, description, category } = kept.values;
  return { ...EMPTY_FORM, title, description, category };
}

/** The save may end after the author left and went on with the new course: that one is kept. */
export function forgetCarried(owner: string, carried: FormValues): void {
  if (JSON.stringify(carriedFrom(owner)) === JSON.stringify(carried)) {
    forgetKeptCourse();
  }
}
