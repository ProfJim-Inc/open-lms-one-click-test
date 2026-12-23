'use client';

import { Button, Lozenge, RowList, Table, type TableColumn } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { LEARNERS_COPY as C, STATUS_TONE } from './learners-copy';
import type { LearnerRow } from './model';
import * as S from './styles';
import type { LearnerActions } from './useLearnerActions';

export interface LearnersListProps {
  rows: LearnerRow[];
  busy: boolean;
  /** Left out for someone who only reads. */
  actions?: LearnerActions;
}

function RowAction({ row, actions }: { row: LearnerRow; actions: LearnerActions }): JSX.Element {
  const label = row.removed ? C.enrolAgain : C.remove;
  return (
    <Button
      size="sm"
      variant="tertiary"
      aria-disabled={actions.busy || undefined}
      aria-label={`${label}: ${row.name}`}
      onClick={() => actions.start(row)}
    >
      {label}
    </Button>
  );
}

const Name = ({ row }: { row: LearnerRow }): JSX.Element => (
  <S.Name>
    {row.name}
    {row.removed ? <Lozenge tone="warning">{C.removed}</Lozenge> : null}
  </S.Name>
);

const COLUMNS: TableColumn<LearnerRow>[] = [
  { key: 'name', header: 'Learner', cell: (row) => <Name row={row} />, pinned: true },
  {
    key: 'progress',
    header: 'Progress',
    cell: (row) => <Lozenge tone={STATUS_TONE[row.status]}>{row.progress}</Lozenge>,
  },
  { key: 'watched', header: 'Time spent', cell: (row) => row.watched },
  { key: 'active', header: 'Last active', cell: (row) => row.lastActive },
  { key: 'enrolled', header: 'Enrolled', cell: (row) => row.enrolled },
];

const columnsFor = (actions?: LearnerActions): TableColumn<LearnerRow>[] =>
  actions
    ? [
        ...COLUMNS,
        {
          key: 'action',
          header: 'Change',
          hideHeader: true,
          width: 130,
          cell: (row) => <RowAction row={row} actions={actions} />,
        },
      ]
    : COLUMNS;

/** The learners: a table where there is room, a list of rows on a phone. */
export function LearnersList({ rows, busy, actions }: LearnersListProps): JSX.Element {
  return (
    <>
      <S.WideOnly>
        <Table
          caption={C.table}
          columns={columnsFor(actions)}
          rows={rows}
          getRowId={(row) => row.key}
          busy={busy}
        />
      </S.WideOnly>
      <S.NarrowOnly aria-busy={busy || undefined}>
        <RowList
          aria-label={C.table}
          items={rows.map((row) => ({
            key: row.key,
            title: <Name row={row} />,
            caption: `${row.progress} • Time spent: ${row.watched} • Enrolled ${row.enrolled}`,
            meter: row.share,
            badge: actions ? <RowAction row={row} actions={actions} /> : undefined,
          }))}
        />
      </S.NarrowOnly>
    </>
  );
}
