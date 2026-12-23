'use client';

import type { JSX } from 'react';
import type { Course, ShownContent } from '../../../../_api/course-shape';
import { STATE_COPY } from '../_copy/courses';
import { CoursesProblem } from '../_list/CoursesProblem';
import { draftOf } from '../_modules/draft';
import type { ModulesView } from '../_modules/load';
import { curriculumOf, curriculumOfModules } from '../_outline/course-modules';
import { CourseOutline } from '../_outline/CourseOutline';
import { EditLink } from '../_outline/outline-styles';
import { contentPath, editPath, stateOf } from './model';

export const WHOLE = { kind: 'whole' } as const;

/** Everything in it that opens, when that is known. */
export const contentsOf = (content: ModulesView): ShownContent[] | undefined =>
  content.kind === 'modules'
    ? content.modules.modules.flatMap(({ items }) => items.map((item) => item.content))
    : undefined;

/** What the course is made of, or that it could not be read. */
function partsOf(course: Course, content: ModulesView) {
  if (content.kind === 'problem') {
    const problem = <CoursesProblem problem={content.problem} />;
    return { modules: [], counts: course.moduleCounts, problem };
  }
  if (course.moduleCounts === undefined || content.kind === 'whole') {
    return { modules: curriculumOf(course) };
  }
  const { modules } = content.modules;
  return { modules: modules.length === 0 ? [] : curriculumOfModules(draftOf(content.modules)) };
}

export interface SavedOutlineProps {
  course: Course;
  content: ModulesView;
  heading?: 'h1' | 'h2';
}

/** A saved course, on its own page and in its last step. */
export function SavedOutline({ course, content, heading = 'h1' }: SavedOutlineProps): JSX.Element {
  const edit = <EditLink href={editPath(course.id)}>Edit details</EditLink>;
  const canChange = content.kind === 'modules' && content.modules.canChange;
  return (
    <CourseOutline
      title={course.title}
      heading={heading}
      description={course.description}
      category={course.category}
      thumbnailUrl={course.thumbnailUrl}
      status={STATE_COPY[stateOf(course)].label}
      {...partsOf(course, content)}
      edit={edit}
      editContent={
        canChange ? <EditLink href={contentPath(course.id)}>Edit content</EditLink> : null
      }
    />
  );
}
