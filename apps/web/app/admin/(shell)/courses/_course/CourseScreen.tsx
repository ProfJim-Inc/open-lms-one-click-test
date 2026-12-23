'use client';

import { AlertIcon, EmptyState, Notice, PageHeader, SectionCard } from '@open-lms/maker-ui';
import { useEffect, type JSX } from 'react';
import type { Course } from '../../../../_api/course-shape';
import { ActionLink, Card, PageStack } from '../../../_ui/parts';
import { AssignedSection } from '../_assigned/AssignedSection';
import type { AssignedView } from '../_assigned/load';
import { MARK_COPY, MISSING_COPY } from '../_copy/courses';
import { LEARNERS_COPY } from '../_learners/learners-copy';
import { LearnersSection } from '../_learners/LearnersSection';
import type { LearnersView } from '../_learners/load';
import { CoursesProblem } from '../_list/CoursesProblem';
import { COURSES_PATH } from '../_list/list-state';
import type { MayReadView } from '../_mayread/load';
import { MayReadSection } from '../_mayread/MayReadSection';
import type { ModulesView } from '../_modules/load';
import type { Abilities } from './abilities';
import { CourseHeader, Trail } from './CourseHeader';
import type { CourseView } from './load';
import { coursePath, stateOf, type LearnerCounts } from './model';
import { contentsOf, SavedOutline, WHOLE } from './SavedOutline';
import * as S from './styles';

/** Why the page was opened: after saving, or to enrol people straight away. */
export type Mark = 'added' | 'changed' | 'enrol' | null;

/** Acted on once; the mark then leaves the address so a reload does not repeat it. */
function useMarkOnce(mark: Mark): void {
  useEffect(() => {
    if (mark !== null) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [mark]);
}

/** Said by the page for a course that is not there, whoever asks. */
export function MissingCourse({ back = COURSES_PATH }: { back?: string }): JSX.Element {
  return (
    <PageStack>
      <PageHeader title={MISSING_COPY.title} />
      <Card>
        <EmptyState
          icon={<AlertIcon />}
          title={MISSING_COPY.body}
          action={<ActionLink href={back}>{MISSING_COPY.back}</ActionLink>}
        />
      </Card>
    </PageStack>
  );
}

export interface CourseScreenProps {
  view: CourseView;
  /** What the course is made of. Left out where there is no course to show. */
  content?: ModulesView;
  /** Null where there is nothing to decide, or not by this person. */
  mayRead?: MayReadView | null;
  /** Left out for someone who may not change who gets the course. */
  assigned?: AssignedView | null;
  /** Null for someone who may not see who is enrolled. */
  learners: LearnersView | null;
  /** How many learners a draft has. Null or left out when that is not known. */
  counts?: LearnerCounts | null;
  abilities: Abilities;
  mark: Mark;
}

/** What was just done. */
function MarkNotice({ mark }: { mark: Mark }): JSX.Element | null {
  return mark === null || mark === 'enrol' ? null : <Notice tone="info">{MARK_COPY[mark]}</Notice>;
}

function OneCourse(props: CourseScreenProps & { course: Course }): JSX.Element {
  const { course, content = WHOLE, learners, abilities, mark } = props;
  useMarkOnce(mark);
  const hasModules = course.moduleCounts !== undefined;
  // An empty course gets modules with the first thing that goes in.
  const canHave =
    course.content === null && content.kind === 'modules' && content.modules.canChange;
  return (
    <S.CoursePage>
      <CourseHeader
        course={course}
        state={stateOf(course, hasModules ? contentsOf(content) : undefined)}
        hasModules={hasModules || canHave}
        counts={props.counts}
      />
      <MarkNotice mark={mark} />
      <SavedOutline course={course} content={content} />
      <MayReadSection courseId={course.id} view={props.mayRead} />
      <AssignedSection courseId={course.id} view={props.assigned} canAssign={abilities.enrol} />
      {learners === null || learners.kind === 'missing' ? (
        <SectionCard title={LEARNERS_COPY.title}>
          <S.Standing>{LEARNERS_COPY.hidden}</S.Standing>
        </SectionCard>
      ) : (
        <LearnersSection
          course={{ id: course.id, title: course.title }}
          view={learners}
          base={coursePath(course.id)}
          abilities={abilities}
          enrolNow={mark === 'enrol'}
        />
      )}
    </S.CoursePage>
  );
}

/** One course's page: the course, or why there is none to show. */
export function CourseScreen(props: CourseScreenProps): JSX.Element {
  const { view, learners } = props;
  // Deleted between the two reads: the learners answer is the later one.
  if (view.kind === 'missing' || learners?.kind === 'missing') {
    return <MissingCourse />;
  }
  if (view.kind === 'problem') {
    return (
      <PageStack>
        <PageHeader title="Course" breadcrumbs={<Trail current="Course" />} />
        <CoursesProblem problem={view.problem} />
      </PageStack>
    );
  }
  return <OneCourse {...props} course={view.course} />;
}
