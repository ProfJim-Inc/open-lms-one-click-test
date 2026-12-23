'use client';

import type { Role } from '@open-lms/contracts';
import { SectionCard, Table, type TableColumn } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { roleLabel } from '../../people/_copy/roles';
import { MATRIX, MATRIX_ROLES, type MatrixRow } from '../_copy/matrix';
import * as C from '../_copy/screen';
import type { RoleCount } from '../_state/load';
import { Held } from './Held';
import { RoleCards, type RoleCardsProps } from './RoleCards';
import * as S from './styles';
import { Tag } from './Tag';

// The narrowest content the table is drawn in, so it never scrolls sideways.
const TABLE_MIN_WIDTH = 700;
const LAST_PLACE = C.SCOPE_CHAIN.length - 1;

type Counts = readonly RoleCount[];
const countOf = (counts: Counts, role: Role): number | string | undefined =>
  C.tabCount(counts.find((entry) => entry.role === role));

function Count({ count }: { count: number | string | undefined }): JSX.Element | null {
  return count === undefined ? null : (
    <S.Count>
      {count}
      <VisuallyHidden> {C.countUnit(count)}</VisuallyHidden>
    </S.Count>
  );
}

const columnsFor = ({ counts, learners }: RoleCardsProps): TableColumn<MatrixRow>[] => [
  {
    key: 'what',
    header: 'What they may do',
    hideHeader: true,
    width: '22%',
    cell: (row) => row.label,
  },
  {
    key: 'learner',
    header: (
      <S.RoleHead>
        {C.LEARNER} <S.Count>{C.learnerCount(learners)}</S.Count>
      </S.RoleHead>
    ),
    align: 'center',
    cell: (row) => <Held level={row.everyone ? 'all' : 'none'} />,
  },
  ...MATRIX_ROLES.map((role): TableColumn<MatrixRow> => ({
    key: role,
    header: (
      <S.RoleHead>
        {roleLabel(role)} <Count count={countOf(counts, role)} />
      </S.RoleHead>
    ),
    align: 'center',
    cell: (row) => <Held level={row.cells[role]} />,
  })),
];

/** "Who can do what", straight from the contract's table of roles and permissions. */
export function PermissionTable(props: RoleCardsProps): JSX.Element {
  return (
    <>
      <S.TableOnly>
        <Table
          caption={C.TITLE}
          columns={columnsFor(props)}
          rows={MATRIX}
          getRowId={(row) => row.label}
          minWidth={TABLE_MIN_WIDTH}
        />
      </S.TableOnly>
      <S.CardsOnly>
        <RoleCards {...props} />
      </S.CardsOnly>
    </>
  );
}

/** Where a role can apply, and who gives it. */
export function RoleFacts(): JSX.Element {
  return (
    <S.Pair>
      <SectionCard title={<S.Eyebrow>{C.SCOPE_TITLE}</S.Eyebrow>}>
        <S.Stack>
          <S.Chain>
            {C.SCOPE_CHAIN.map((name, index) => (
              <li key={name}>
                <Tag data-tone="teal">{name}</Tag>
                {index === LAST_PLACE ? null : <S.Arrow aria-hidden="true">→</S.Arrow>}
              </li>
            ))}
          </S.Chain>
          <S.Small>{C.SCOPE_TEXT}</S.Small>
        </S.Stack>
      </SectionCard>
      <SectionCard title={<S.Eyebrow>{C.SOURCES_TITLE}</S.Eyebrow>}>
        <S.Stack>
          <S.Chain>
            {C.SOURCES.map((name) => (
              <li key={name}>
                <Tag>{name}</Tag>
              </li>
            ))}
          </S.Chain>
          <S.Small>{C.SOURCES_TEXT}</S.Small>
        </S.Stack>
      </SectionCard>
    </S.Pair>
  );
}
