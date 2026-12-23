'use client';

import { ConfirmDialog, EmptyState, SectionCard, UsersIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { Abilities } from '../_course/abilities';
import { ChangeMessage, SectionProblem, useLast } from '../_course/section-parts';
import { EnrolPeople } from '../_enrol/EnrolPeople';
import { Pager } from '../_list/Pager';
import { LEARNERS_COPY as C, learnersCount, learnersProblem, removeTitle } from './learners-copy';
import { LearnersList } from './LearnersList';
import type { LearnersView } from './load';
import * as S from './styles';
import { useLearnerActions, type LearnerActions } from './useLearnerActions';
import { usePages } from './usePages';

interface LearnersProps {
  view: Extract<LearnersView, { kind: 'learners' }>;
  base: string;
  actions?: LearnerActions;
}

function Learners({ view, base, actions }: LearnersProps): JSX.Element {
  const { pending, list, go } = usePages(base, view.after);
  const none = view.rows.length === 0;
  return (
    <S.Stack ref={list} tabIndex={-1}>
      {none ? (
        <EmptyState
          icon={<UsersIcon />}
          title={C.emptyTitle}
          body={actions ? C.emptyCanEnrol : C.emptyReadOnly}
        />
      ) : (
        <LearnersList rows={view.rows} busy={pending} actions={actions} />
      )}
      {none && view.after === null ? null : (
        <Pager
          label={C.pages}
          count={learnersCount(view.rows.length)}
          filters={base}
          after={view.after}
          next={view.next}
          pending={pending}
          onPage={go}
        />
      )}
    </S.Stack>
  );
}

export interface LearnersSectionProps {
  course: { id: string; title: string };
  view: Exclude<LearnersView, { kind: 'missing' }>;
  /** The page's own address, without the position in the list. */
  base: string;
  abilities: Abilities;
  /** Opens the enrol dialog with the page. */
  enrolNow?: boolean;
}

/** Who is enrolled and how far they are, with enrolling and removing for those who may. */
export function LearnersSection(props: LearnersSectionProps): JSX.Element {
  const { course, view, base, abilities, enrolNow = false } = props;
  const actions = useLearnerActions(course.id);
  const name = useLast(actions.asking?.name);
  return (
    <SectionCard
      title={C.title}
      description={C.intro}
      actions={abilities.enrol ? <EnrolPeople course={course} startOpen={enrolNow} /> : undefined}
    >
      <ChangeMessage message={actions.message} />
      {view.kind === 'problem' ? (
        <SectionProblem text={learnersProblem(view.problem)} />
      ) : (
        <Learners view={view} base={base} actions={abilities.remove ? actions : undefined} />
      )}
      <ConfirmDialog
        open={actions.asking !== null}
        onClose={actions.cancel}
        onConfirm={() => void actions.remove()}
        title={removeTitle(name, course.title)}
        message={C.removeBody}
        confirmLabel={C.remove}
        tone="danger"
        loading={actions.busy}
      />
    </SectionCard>
  );
}
