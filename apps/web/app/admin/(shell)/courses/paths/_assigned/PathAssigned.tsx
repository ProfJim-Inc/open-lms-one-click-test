'use client';

import { Button, ConfirmDialog, Menu, RowList } from '@open-lms/maker-ui';
import { useId, useMemo, useState, type JSX } from 'react';
import * as S from '../../_assigned/styles';
import { ChangeMessage, SectionProblem, useLast } from '../../_course/section-parts';
import { AssignPath } from './AssignPath';
import { ChangeDue } from './ChangeDue';
import {
  actionsFor,
  assignedProblem,
  assignedText,
  changedText,
  COPY as C,
  REMOVE_BODY,
  removeTitle,
  showAll,
} from './copy';
import type { AssignmentsView } from './load';
import { toRow, type AssignmentRow } from './model';
import { assignStepOf, STEP_VARIANT, type AssignStep } from './step';
import { Head as HeadRow } from './styles';
import { useTake } from './useTake';

/** How many are shown before "Show all": the page is about the path, not this list. */
const SHOWN_FIRST = 5;

interface ListProps {
  rows: readonly AssignmentRow[];
  /** Why Assign waits, while it does. */
  waitId: string | undefined;
  more: boolean;
  onChange: (row: AssignmentRow) => void;
  onRemove: (row: AssignmentRow) => void;
}

function List({ rows, waitId, more, onChange, onRemove }: ListProps): JSX.Element {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN_FIRST);
  if (rows.length === 0) {
    return waitId ? <S.Text id={waitId}>{C.addFirst}</S.Text> : <S.Text>{C.empty}</S.Text>;
  }
  const menuOf = (row: AssignmentRow) => (
    <Menu
      label={actionsFor(row.name)}
      items={[
        { id: 'due', label: C.change, onSelect: () => onChange(row) },
        { id: 'remove', label: C.remove, danger: true, onSelect: () => onRemove(row) },
      ]}
    />
  );
  return (
    <>
      <RowList
        aria-label={C.list}
        items={shown.map((row) => ({
          key: row.id,
          title: row.name,
          caption: row.caption,
          badge: menuOf(row),
        }))}
      />
      {shown.length < rows.length ? (
        <Button size="sm" variant="secondary" onClick={() => setAll(true)}>
          {showAll(rows.length)}
        </Button>
      ) : null}
      {more && all ? <S.Text>{C.more}</S.Text> : null}
    </>
  );
}

interface HeadProps {
  titleId: string;
  step: AssignStep;
  waitId: string;
  onAssign?: () => void;
}

function Head({ titleId, step, waitId, onAssign }: HeadProps): JSX.Element {
  return (
    <HeadRow>
      <div>
        <S.Title id={titleId}>{C.title}</S.Title>
        <S.Text>{C.intro}</S.Text>
      </div>
      {onAssign ? (
        <Button
          variant={STEP_VARIANT[step]}
          disabled={step === 'wait'}
          aria-describedby={step === 'wait' ? waitId : undefined}
          onClick={onAssign}
        >
          {C.open}
        </Button>
      ) : null}
    </HeadRow>
  );
}

interface OpenDialogProps {
  pathId: string;
  open: 'assign' | AssignmentRow;
  onDone: (text: string) => void;
  onClose: () => void;
}

const OpenDialog = ({ pathId, open, onDone, onClose }: OpenDialogProps): JSX.Element =>
  open === 'assign' ? (
    <AssignPath
      pathId={pathId}
      onAssigned={(name, created) => onDone(assignedText(name, created))}
      onClose={onClose}
    />
  ) : (
    <ChangeDue
      pathId={pathId}
      row={open}
      onChanged={(name) => onDone(changedText(name))}
      onClose={onClose}
    />
  );

function RemoveQuestion({ taking }: { taking: ReturnType<typeof useTake> }): JSX.Element {
  const { asking, busy, ask, take } = taking;
  return (
    <ConfirmDialog
      open={asking !== null}
      title={removeTitle(useLast(asking?.name))}
      message={REMOVE_BODY}
      confirmLabel={C.remove}
      tone="danger"
      loading={busy}
      onClose={() => ask(null)}
      onConfirm={() => void take()}
    />
  );
}

export interface PathAssignedProps {
  pathId: string;
  view: Exclude<AssignmentsView, { kind: 'missing' }>;
  /** Finding a person or a group needs one more permission than taking the path away. */
  canAssign: boolean;
  /** A path with no courses is not assigned yet. */
  hasCourses: boolean;
}

interface BodyProps {
  view: PathAssignedProps['view'];
  rows: readonly AssignmentRow[];
  taking: ReturnType<typeof useTake>;
  waitId: string | undefined;
  onChange: (row: AssignmentRow) => void;
}

function Body({ view, rows, taking, waitId, onChange }: BodyProps): JSX.Element {
  return view.kind === 'problem' ? (
    <>
      <SectionProblem text={assignedProblem(view.problem)} />
      {waitId ? <S.Text id={waitId}>{C.addFirst}</S.Text> : null}
    </>
  ) : (
    <S.Frame>
      <S.List ref={taking.list} tabIndex={-1}>
        <List
          rows={rows}
          waitId={waitId}
          more={view.more}
          onChange={onChange}
          onRemove={taking.ask}
        />
      </S.List>
    </S.Frame>
  );
}

/** Who gets the path and by when, with giving it, moving a due date and taking it away. */
export function PathAssigned(props: PathAssignedProps): JSX.Element {
  const { pathId, view, canAssign, hasCourses } = props;
  const titleId = useId();
  const waitId = useId();
  const step = assignStepOf(hasCourses, view);
  const rows = useMemo(() => (view.kind === 'assigned' ? view.assignments.map(toRow) : []), [view]);
  const taking = useTake(pathId, rows);
  const [open, setOpen] = useState<OpenDialogProps['open'] | null>(null);
  const close = () => setOpen(null);
  const done = (text: string) => {
    close();
    taking.say({ ok: true, text });
  };
  return (
    <S.Section aria-labelledby={titleId}>
      <Head
        titleId={titleId}
        step={step}
        waitId={waitId}
        onAssign={canAssign ? () => setOpen('assign') : undefined}
      />
      <S.Messages>
        <ChangeMessage message={taking.message} />
      </S.Messages>
      <Body
        view={view}
        rows={rows}
        taking={taking}
        waitId={step === 'wait' ? waitId : undefined}
        onChange={setOpen}
      />
      {open === null ? null : (
        <OpenDialog pathId={pathId} open={open} onDone={done} onClose={close} />
      )}
      <RemoveQuestion taking={taking} />
    </S.Section>
  );
}
