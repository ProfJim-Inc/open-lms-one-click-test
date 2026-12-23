'use client';

import { Lozenge, Table, type TableColumn } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import * as S from '../../../../_list/styles';
import { Card } from '../../../../_ui/parts';
import { KEEPER_COPY, memberCount } from '../_copy/groups';
import { keptBy } from '../_group/rules';
import { groupHref } from './list-state';
import type { GroupRow } from './load';

const CAPTION = 'Groups';
const KEPT_WIDTH = 170;
const COUNT_WIDTH = 130;
// Fits the narrowest content a table is drawn in, a tablet held upright.
const TABLE_MIN_WIDTH = 520;

export function KeeperBadge({ source }: { source: string }): JSX.Element {
  const { label, tone } = KEEPER_COPY[keptBy(source)];
  return <Lozenge tone={tone}>{label}</Lozenge>;
}

const COLUMNS: readonly TableColumn<GroupRow>[] = [
  {
    key: 'name',
    header: 'Group',
    cell: (group) => (
      <S.LeadCell>
        <S.NameLink href={groupHref(group.id)}>{group.name}</S.NameLink>
      </S.LeadCell>
    ),
  },
  {
    key: 'kept',
    header: 'Type',
    width: KEPT_WIDTH,
    cell: (group) => <KeeperBadge source={group.source} />,
  },
  {
    key: 'people',
    header: 'People',
    align: 'end',
    width: COUNT_WIDTH,
    cell: (group) => memberCount(group.memberCount),
  },
];

/** One group on a phone: its name and how many people, then who keeps it. */
function GroupRowLink({ group }: { group: GroupRow }): JSX.Element {
  return (
    <S.RowLink href={groupHref(group.id)}>
      <S.RowText>
        <S.RowTop>
          <S.RowName>{group.name}</S.RowName>
          <S.RowCount>{memberCount(group.memberCount)}</S.RowCount>
        </S.RowTop>
        <S.SecondLine>{KEEPER_COPY[keptBy(group.source)].label}</S.SecondLine>
      </S.RowText>
    </S.RowLink>
  );
}

export interface GroupResultsProps {
  groups: readonly GroupRow[];
  /** The next groups are on their way; these stay, dimmed. */
  busy: boolean;
}

/** One page of groups: a table on a wide screen, a list of rows on a phone. */
export function GroupResults({ groups, busy }: GroupResultsProps): JSX.Element {
  return (
    <>
      <S.WideOnly>
        <Table
          caption={CAPTION}
          columns={COLUMNS}
          rows={groups}
          getRowId={(group) => group.id}
          minWidth={TABLE_MIN_WIDTH}
          busy={busy}
        />
      </S.WideOnly>
      <S.NarrowOnly aria-busy={busy || undefined}>
        <Card>
          <S.Rows aria-label={CAPTION}>
            {groups.map((group) => (
              <S.RowItem key={group.id}>
                <GroupRowLink group={group} />
              </S.RowItem>
            ))}
          </S.Rows>
        </Card>
      </S.NarrowOnly>
    </>
  );
}
