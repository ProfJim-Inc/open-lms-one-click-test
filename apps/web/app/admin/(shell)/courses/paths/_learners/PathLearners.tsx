'use client';

import {
  EmptyState,
  Lozenge,
  RowList,
  SectionCard,
  Table,
  ToggleGroup,
  UsersIcon,
  type TableColumn,
} from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import type { JSX } from 'react';
import { SectionProblem } from '../../_course/section-parts';
import { learnersCount } from '../../_learners/learners-copy';
import * as S from '../../_learners/styles';
import { usePages } from '../../_learners/usePages';
import { Pager } from '../../_list/Pager';
import { COPY as C, learnersProblem } from './copy';
import type { LearnersFilter, PathLearnersView } from './load';
import { toRow, type PathLearnerRow } from './model';

const Late = (): JSX.Element => <Lozenge tone="error">{C.overdue}</Lozenge>;

const Due = ({ row }: { row: PathLearnerRow }): JSX.Element => (
  <S.Name>
    {row.due ?? C.noDue}
    {row.overdue ? <Late /> : null}
  </S.Name>
);

const Progress = ({ row }: { row: PathLearnerRow }): JSX.Element => (
  <S.Name>
    <Lozenge tone={row.doneOn === null ? 'neutral' : 'success'}>{row.progress}</Lozenge>
    {row.doneOn}
  </S.Name>
);

const COLUMNS: TableColumn<PathLearnerRow>[] = [
  { key: 'name', header: 'Learner', cell: (row) => <S.Name>{row.name}</S.Name>, pinned: true },
  { key: 'progress', header: 'Progress', cell: (row) => <Progress row={row} /> },
  { key: 'due', header: 'Due', cell: (row) => <Due row={row} /> },
  { key: 'given', header: 'Assigned', cell: (row) => row.given },
];

const captionOf = ({ progress, doneOn, due }: PathLearnerRow): string =>
  `${progress}${doneOn === null ? '' : ` ${doneOn}`} • ${due === null ? C.noDue : `Due ${due}`}`;

/** A table where there is room, a list of rows on a phone. */
function Rows({ rows, busy }: { rows: PathLearnerRow[]; busy: boolean }): JSX.Element {
  return (
    <>
      <S.WideOnly>
        <Table
          caption={C.table}
          columns={COLUMNS}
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
            title: row.name,
            caption: captionOf(row),
            meter: row.share,
            badge: row.overdue ? <Late /> : undefined,
          }))}
        />
      </S.NarrowOnly>
    </>
  );
}

const addressOf = (base: string, filter: LearnersFilter): string =>
  filter === 'overdue' ? `${base}?show=overdue` : base;

interface LearnersProps {
  view: Extract<PathLearnersView, { kind: 'learners' }>;
  base: string;
}

function Learners({ view, base }: LearnersProps): JSX.Element {
  const { filter, learners, after, next } = view;
  const address = addressOf(base, filter);
  const { pending, list, go } = usePages(address, after);
  if (learners.length === 0 && after === null) {
    return filter === 'overdue' ? (
      <EmptyState icon={<UsersIcon />} title={C.noneLateTitle} body={C.noneLateBody} />
    ) : (
      <EmptyState icon={<UsersIcon />} title={C.emptyTitle} body={C.emptyBody} />
    );
  }
  return (
    <S.Stack ref={list} tabIndex={-1}>
      <Rows rows={learners.map(toRow)} busy={pending} />
      <Pager
        label={C.pages}
        count={learnersCount(learners.length)}
        filters={address}
        after={after}
        next={next}
        pending={pending}
        onPage={go}
      />
    </S.Stack>
  );
}

function Filter({ view, base }: LearnersProps): JSX.Element {
  const router = useRouter();
  return (
    <ToggleGroup
      aria-label={C.show}
      value={view.filter}
      options={[
        { value: 'all', label: C.all },
        { value: 'overdue', label: `${C.overdue} (${view.report.overdue})` },
      ]}
      onChange={(value) => router.push(addressOf(base, value as LearnersFilter), { scroll: false })}
    />
  );
}

export interface PathLearnersProps {
  view: Exclude<PathLearnersView, { kind: 'missing' }>;
  /** The page's own address. */
  base: string;
}

/** Everyone on the path or only those who are late, with how far they are. */
export function PathLearners({ view, base }: PathLearnersProps): JSX.Element {
  const isUsed = view.kind === 'learners' && view.report.learners > 0;
  return (
    <SectionCard
      title={C.title}
      description={C.intro}
      actions={isUsed ? <Filter view={view} base={base} /> : undefined}
    >
      {view.kind === 'problem' ? (
        <SectionProblem text={learnersProblem(view.problem)} />
      ) : (
        <Learners view={view} base={base} />
      )}
    </SectionCard>
  );
}
