'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { publishCourseAction } from '../_actions/actions';
import type { PublishResult } from '../_actions/change';
import { coursePath, publishedPath, publishPath } from '../_course/model';
import type { FieldErrors } from '../_form/course-form';
import type { Problem } from '../_form/useCourseForm';
import { editOf, isChanged, isStored } from '../_modules/edit';
import { EDITOR_COPY as E } from '../_modules/editor-copy';
import { readStored } from '../_modules/read-stored';
import { useIsLeft } from '../_modules/useIsLeft';
import type { PackageHost } from '../_modules/usePackageItem';
import { NEW_COPY } from './new-copy';
import { saveCourse, type CourseEnd } from './save-course';
import type { NewCourseState } from './useNewCourse';

/** The two ways a new course is finished. */
export type Finishing = 'draft' | 'publish';
export type Saving = Finishing | 'package';

/** Why the last save did not get to its end. */
export type SaveProblem =
  | Extract<CourseEnd, { kind: 'merged' }>
  | {
      kind: 'refused';
      problem: Problem;
      /** The course is there as a draft, and only what is in it is not saved. */
      made: boolean;
    };

const LOST = { kind: 'unreachable' } as const;
const CONFLICT = { kind: 'conflict' } as const;

type Saved = Extract<CourseEnd, { kind: 'saved' }>;

/** Where the saved course is shown, with what came of publishing it. */
async function placeOf({ id }: Saved, how: Finishing): Promise<string> {
  if (how === 'draft') {
    return `${coursePath(id)}?added=1`;
  }
  const result = await publishCourseAction(id, true).catch((): PublishResult => LOST);
  return result.kind === 'done' ? publishedPath(id) : `${publishPath(id)}?kept=1`;
}

const isAboutDetails = ({ title, description, category }: FieldErrors): boolean =>
  Boolean(title ?? description ?? category);

const problemOf = (end: Exclude<CourseEnd, Saved>): SaveProblem => {
  if (end.kind === 'merged') {
    return end;
  }
  return end.kind === 'invalid'
    ? { kind: 'refused', problem: CONFLICT, made: false }
    : { kind: 'refused', problem: end.failure, made: end.made };
};

const NOTHING = () => undefined;
type Ended = { ok: true; end: Saved } | { ok: false; tell: () => void };

/** Saves the new course with what is in it, one save at a time. */
function useSaving(course: NewCourseState) {
  const [saving, setSaving] = useState<Saving | null>(null);
  const [failed, setFailed] = useState<{ why: SaveProblem; at: number } | null>(null);
  const sending = useRef(false);
  const over = () => {
    sending.current = false;
    setSaving(null);
  };
  /** Busy until `over`, as what comes next belongs to it. */
  const run = async (how: Saving): Promise<Ended> => {
    if (sending.current) {
      return { ok: false, tell: NOTHING };
    }
    sending.current = true;
    setSaving(how);
    setFailed(null);
    const hasContent = how === 'package' || isChanged(course.edit) || course.edit.sent.length > 0;
    const end = await saveCourse(course, hasContent);
    if (end.kind === 'saved') {
      return { ok: true, end };
    }
    over();
    if (end.kind === 'invalid' && isAboutDetails(end.errors)) {
      return { ok: false, tell: () => course.refuseDetails(end.errors) };
    }
    return { ok: false, tell: () => setFailed({ why: problemOf(end), at: course.changes }) };
  };
  // What went wrong is about what was sent: once that changes, it no longer holds.
  const holds = failed?.why.kind === 'merged' || failed?.at === course.changes;
  return { run, over, saving, failed: holds ? (failed?.why ?? null) : null };
}

function noteOf({ courseId, edit }: NewCourseState): string | null {
  if (courseId === null) {
    return NEW_COPY.draftFirst;
  }
  return isStored(edit) ? null : E.packageSaves;
}

/** Lets a package go in: the course is saved as a draft first, with the module it goes to. */
function packagesOf(course: NewCourseState, { run, over }: ReturnType<typeof useSaving>) {
  const { courseId, edit } = course;
  const packages: PackageHost = {
    note: noteOf(course),
    ready: async () => {
      if (courseId !== null && isStored(edit)) {
        return { ok: true, courseId, saved: null };
      }
      const ended = await run('package');
      if (!ended.ok) {
        return ended;
      }
      over();
      return { ok: true, courseId: ended.end.id, saved: ended.end.modules };
    },
    take: (stored) => course.markEdit(editOf(stored)),
    read: readStored,
  };
  return packages;
}

/**
 * Saves the new course with what is in it, then publishes it when asked. A course that is there
 * but was not published leads to its last step, so trying again cannot make a second one.
 */
export function useSaveCourse(course: NewCourseState) {
  const router = useRouter();
  const isLeft = useIsLeft();
  const saver = useSaving(course);
  const save = async (how: Finishing) => {
    const ended = await saver.run(how);
    if (!ended.ok) {
      ended.tell();
      return;
    }
    course.forget();
    const place = await placeOf(ended.end, how);
    // Busy until the next page is there. Whoever left while it was being saved stays away.
    if (!isLeft.current) {
      router.push(place);
    }
  };
  const { saving, failed } = saver;
  return { save, saving, failed, packages: packagesOf(course, saver) };
}
