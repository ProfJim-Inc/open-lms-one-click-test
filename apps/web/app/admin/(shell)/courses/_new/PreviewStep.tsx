'use client';

import { Notice } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { STATE_COPY } from '../_copy/courses';
import { stateOfContents, type CourseState } from '../_course/model';
import type { FormValues } from '../_form/course-form';
import { nameOf, type Draft } from '../_modules/draft';
import { curriculumOfModules } from '../_outline/course-modules';
import { CourseOutline } from '../_outline/CourseOutline';
import { EditButton } from '../_outline/outline-styles';
import { NEW_COPY as C } from './new-copy';
import { SaveAlert } from './NotSaved';
import type { Step } from './steps';
import type { SaveProblem } from './useSaveCourse';

export interface PreviewStepProps {
  values: FormValues;
  draft: Draft;
  failed: SaveProblem | null;
  go: (step: Step) => void;
}

/** Where the new course stands: whether it could be published as it is here. */
export const stateOfDraft = (draft: Draft): Exclude<CourseState, 'published'> =>
  stateOfContents(draft.flatMap(({ items }) => items.map(({ content }) => content)));

/** Why the course cannot be published yet, if it cannot. */
const MISSING = { no_content: C.needsContent, needs_length: C.needsLength, ready: null } as const;

/** The last step: the course as it will be saved. */
export function PreviewStep({ values, draft, failed, go }: PreviewStepProps): JSX.Element {
  const reason = MISSING[stateOfDraft(draft)];
  const isEmpty = draft.every(({ items }) => items.length === 0);
  const modules = draft.map((module) => ({ ...module, title: nameOf(module) }));
  return (
    <>
      <SaveAlert failed={failed} />
      {reason ? <Notice tone="info">{reason}</Notice> : null}
      <CourseOutline
        title={values.title.trim()}
        heading="h2"
        description={values.description}
        category={values.category.trim() || null}
        // A new course has no picture of its own yet: this is the one the list will draw.
        thumbnailUrl={null}
        status={STATE_COPY.ready.label}
        modules={isEmpty && draft.length === 1 ? [] : curriculumOfModules(modules)}
        editContent={
          <EditButton type="button" onClick={() => go('content')}>
            {C.editContent}
          </EditButton>
        }
        edit={
          <EditButton type="button" onClick={() => go('details')}>
            {C.editDetails}
          </EditButton>
        }
      />
    </>
  );
}
