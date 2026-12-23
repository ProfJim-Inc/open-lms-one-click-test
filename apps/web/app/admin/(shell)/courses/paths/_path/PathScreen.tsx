'use client';

import type { LearningPath } from '@open-lms/contracts';
import { Breadcrumbs, PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { PageStack, ShellLink } from '../../../../_ui/parts';
import type { Abilities } from '../../_course/abilities';
import { CoursePage } from '../../_course/styles';
import { Outline } from '../../_outline/outline-styles';
import type { AssignmentsView } from '../_assigned/load';
import { PathAssigned } from '../_assigned/PathAssigned';
import { PATHS_COPY as C } from '../_copy/paths';
import type { PathLearnersView } from '../_learners/load';
import { PathLearners } from '../_learners/PathLearners';
import { pathHref, PATHS_PATH } from '../_list/list-state';
import type { PathView } from './load';
import { MissingPath } from './MissingPath';
import { PathCourses } from './PathCourses';
import { PathDetails } from './PathDetails';
import { PathTop } from './PathTop';

const Trail = ({ current }: { current: string }): JSX.Element => (
  <Breadcrumbs
    items={[{ label: C.title, href: PATHS_PATH }, { label: current }]}
    linkComponent={ShellLink}
  />
);

export interface PathScreenProps {
  view: PathView;
  /** Null for someone who may not change who gets the path. */
  assigned: AssignmentsView | null;
  /** Null for someone who may not read progress. */
  learners: PathLearnersView | null;
  abilities: Abilities;
}

/**
 * Whether anybody has the path, as far as this person may see; null when that is not known. Seeing
 * no learners does not say nobody has it: an empty group, or people outside the teams they may see,
 * may have it.
 */
export function isGivenOf({
  assigned,
  learners,
}: Omit<PathScreenProps, 'view' | 'abilities'>): boolean | null {
  if (assigned?.kind === 'assigned') {
    return assigned.assignments.length > 0;
  }
  return learners?.kind === 'learners' && learners.report.learners > 0 ? true : null;
}

/** Progress, once somebody has the path. Who has it says already that nobody does. */
export function showsLearnersOf(props: Omit<PathScreenProps, 'view' | 'abilities'>): boolean {
  const { assigned, learners } = props;
  if (learners === null || learners.kind === 'missing') {
    return false;
  }
  return assigned?.kind !== 'assigned' || isGivenOf(props) === true;
}

function OnePath(props: PathScreenProps & { path: LearningPath }): JSX.Element {
  const { path, assigned, learners, abilities } = props;
  const isGiven = isGivenOf(props);
  return (
    <CoursePage>
      <PathTop path={path} isGiven={isGiven === true} canAssign={abilities.remove}>
        <Trail current={path.title} />
      </PathTop>
      <Outline>
        <PathDetails
          path={path}
          report={learners?.kind === 'learners' ? learners.report : null}
          isGiven={isGiven}
        />
        <PathCourses pathId={path.id} courses={path.courses} />
      </Outline>
      {assigned === null || assigned.kind === 'missing' ? null : (
        <PathAssigned
          pathId={path.id}
          view={assigned}
          canAssign={abilities.enrol}
          hasCourses={path.courses.length > 0}
        />
      )}
      {learners === null || learners.kind === 'missing' || !showsLearnersOf(props) ? null : (
        <PathLearners view={learners} base={pathHref(path.id)} />
      )}
    </CoursePage>
  );
}

/** One learning path's page: the path, or why there is none to show. */
export function PathScreen(props: PathScreenProps): JSX.Element {
  const { view, assigned, learners } = props;
  // Deleted between the reads: the path itself was asked for first.
  if (view.kind === 'missing' || assigned?.kind === 'missing' || learners?.kind === 'missing') {
    return <MissingPath />;
  }
  if (view.kind === 'problem') {
    return (
      <PageStack>
        <PageHeader title={C.one} breadcrumbs={<Trail current={C.one} />} />
        <ProblemCard problem={view.problem} rows={C.rows} clearHref={PATHS_PATH} />
      </PageStack>
    );
  }
  return <OnePath {...props} path={view.path} />;
}
