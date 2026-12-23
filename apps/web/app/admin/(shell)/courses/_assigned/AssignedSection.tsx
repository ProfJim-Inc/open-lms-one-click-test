'use client';

import { Button, ConfirmDialog } from '@open-lms/maker-ui';
import { useId, useState, type JSX } from 'react';
import { ChangeMessage, SectionProblem, useLast } from '../_course/section-parts';
import {
  ASSIGN_COPY as C,
  assignedProblem,
  assignedText,
  removeBody,
  removeTitle,
} from './assign-copy';
import { AssignDialog } from './AssignDialog';
import { AssignedList } from './AssignedList';
import type { AssignedView } from './load';
import type { AssignedRow } from './model';
import * as S from './styles';
import { useUnassign, type Unassign } from './useUnassign';

const NO_ROWS: readonly AssignedRow[] = [];

function RemoveQuestion({ unassign }: { unassign: Unassign }): JSX.Element {
  const name = useLast(unassign.asking?.name);
  return (
    <ConfirmDialog
      open={unassign.asking !== null}
      onClose={unassign.cancel}
      onConfirm={() => void unassign.remove()}
      title={removeTitle(name)}
      message={removeBody(name)}
      confirmLabel={C.remove}
      tone="danger"
      loading={unassign.busy}
    />
  );
}

interface AssignedProps {
  courseId: string;
  view: Exclude<AssignedView, { kind: 'missing' }>;
  /** Finding a group or team needs one more permission than taking the course away. */
  canAssign: boolean;
}

function Assigned({ courseId, view, canAssign }: AssignedProps): JSX.Element {
  const unassign = useUnassign(courseId, view.kind === 'assigned' ? view.rows : NO_ROWS);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const assigned = (name: string, created: boolean): void => {
    setOpen(false);
    unassign.say(assignedText(name, created));
  };
  return (
    <S.Section aria-labelledby={titleId}>
      <S.Head>
        <div>
          <S.Title id={titleId}>{C.title}</S.Title>
          <S.Text>{C.intro}</S.Text>
        </div>
        {canAssign ? (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {C.open}
          </Button>
        ) : null}
      </S.Head>
      <S.Messages>
        <ChangeMessage message={unassign.message} />
      </S.Messages>
      {view.kind === 'problem' ? (
        <SectionProblem text={assignedProblem(view.problem)} />
      ) : (
        <S.Frame>
          <AssignedList rows={view.rows} more={view.more} unassign={unassign} />
        </S.Frame>
      )}
      {open ? (
        <AssignDialog courseId={courseId} onAssigned={assigned} onClose={() => setOpen(false)} />
      ) : null}
      <RemoveQuestion unassign={unassign} />
    </S.Section>
  );
}

export interface AssignedSectionProps extends Omit<AssignedProps, 'view'> {
  /** Nothing shows without it: this person may not see it, or the course is gone. */
  view: AssignedView | null | undefined;
}

/** The groups and teams that get the course, with adding one and taking one away. */
export function AssignedSection({ view, ...rest }: AssignedSectionProps): JSX.Element | null {
  return view && view.kind !== 'missing' ? <Assigned {...rest} view={view} /> : null;
}
