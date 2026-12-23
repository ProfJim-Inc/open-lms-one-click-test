'use client';

import type { JSX } from 'react';
import { ModulesEditor } from '../_modules/ModulesEditor';
import { ToolInstead } from '../_tool/ToolInstead';
import { SaveAlert } from './NotSaved';
import type { NewCourseState } from './useNewCourse';
import type { useSaveCourse } from './useSaveCourse';

export interface ContentStepProps {
  course: Pick<NewCourseState, 'edit' | 'apply' | 'courseId' | 'sent'>;
  saved: ReturnType<typeof useSaveCourse>;
  /** There is an outside tool that a course could be instead. */
  hasTools: boolean;
}

/** The second step: the modules of the course and what is in them. It can be left for later. */
export function ContentStep({ course, saved, hasTools }: ContentStepProps): JSX.Element {
  const { failed, saving, packages } = saved;
  const isEmpty = course.edit.draft.every(({ items }) => items.length === 0);
  const isNew = course.courseId === null && course.sent === null;
  return (
    <>
      <SaveAlert failed={failed} />
      <ModulesEditor
        draft={course.edit.draft}
        apply={course.apply}
        packages={packages}
        busy={saving !== null}
      />
      {hasTools && isEmpty && isNew ? <ToolInstead /> : null}
    </>
  );
}
