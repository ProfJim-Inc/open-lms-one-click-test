'use client';

import type { AuditEvent } from '@open-lms/contracts';
import { Table, type TableColumn } from '@open-lms/maker-ui';
import { useMemo, type JSX } from 'react';
import { NarrowOnly, RowItem, Rows, RowTop } from '../../../../_list/styles';
import { Card } from '../../../../_ui/parts';
import { actionLabel } from '../_copy/actions';
import type { UnitNames } from '../_copy/details';
import { CAPTION } from '../_copy/screen';
import { Actor, Details, PartyName, type DetailsProps } from './RecordParts';
import * as S from './styles';
import { When } from './When';

// Fits the narrowest content a table is drawn in, a tablet held upright.
const MIN_WIDTH = 520;

const columnsWith = (units: UnitNames): readonly TableColumn<AuditEvent>[] => [
  { key: 'time', header: 'Time', width: 128, cell: ({ at }) => <When at={at} /> },
  { key: 'who', header: 'Who', width: '22%', cell: ({ actor }) => <Actor party={actor} /> },
  {
    key: 'action',
    header: 'Action',
    cell: ({ action, subject }) => (
      <>
        {actionLabel(action)}
        <S.WhatInAction>
          <PartyName party={subject} />
        </S.WhatInAction>
      </>
    ),
  },
  {
    key: 'what',
    header: 'What',
    width: '22%',
    cell: ({ subject }) => <PartyName party={subject} />,
  },
  {
    key: 'details',
    header: 'Details',
    cell: (record) => <Details record={record} units={units} />,
  },
];

/** One record on a phone: the action and when, then who, what and the details. */
function RecordRow({ record, units }: DetailsProps): JSX.Element {
  return (
    <S.Record>
      <RowTop>
        <S.RecordAction>{actionLabel(record.action)}</S.RecordAction>
        <S.RecordTime>
          <When at={record.at} />
        </S.RecordTime>
      </RowTop>
      <S.Line>
        <S.Term>Who</S.Term>
        <PartyName party={record.actor} />
      </S.Line>
      <S.Line>
        <S.Term>What</S.Term>
        <PartyName party={record.subject} />
      </S.Line>
      <S.LineDetails>
        <Details record={record} units={units} />
      </S.LineDetails>
    </S.Record>
  );
}

export interface RecordListProps {
  records: readonly AuditEvent[];
  units: UnitNames;
  /** Other records are on their way; these stay, dimmed. */
  busy: boolean;
}

/** One page of the log: a table on a wide screen, a list on a phone. */
export function RecordList({ records, units, busy }: RecordListProps): JSX.Element {
  const columns = useMemo(() => columnsWith(units), [units]);
  return (
    <>
      <S.RecordTable>
        <S.TableCard>
          <Table
            caption={CAPTION}
            columns={columns}
            rows={records}
            getRowId={(record) => record.id}
            minWidth={MIN_WIDTH}
            busy={busy}
          />
        </S.TableCard>
      </S.RecordTable>
      <NarrowOnly aria-busy={busy || undefined}>
        <Card>
          <Rows aria-label={CAPTION}>
            {records.map((record) => (
              <RowItem key={record.id}>
                <RecordRow record={record} units={units} />
              </RowItem>
            ))}
          </Rows>
        </Card>
      </NarrowOnly>
    </>
  );
}
