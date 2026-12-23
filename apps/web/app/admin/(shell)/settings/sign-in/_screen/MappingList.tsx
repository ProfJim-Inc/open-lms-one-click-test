'use client';

import type { Role } from '@open-lms/contracts';
import { Button } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { VisuallyHidden } from '../../../../_ui/parts';
import * as C from '../_copy/mappings';
import type { MappingRow } from '../_state/load';
import * as S from './styles';

/** What was asked about the mappings: to add one, or to change or remove this one. */
export type MappingAsk =
  { kind: 'add' } | { kind: 'change'; row: MappingRow } | { kind: 'remove'; row: MappingRow };

export interface MappingListProps {
  rows: readonly MappingRow[];
  /** The roles this person may give. A mapping to any other one is theirs to read only. */
  roles: readonly Role[];
  /** A change is on its way: the rows stay, dimmed. */
  busy: boolean;
  onAsk: (ask: MappingAsk) => void;
}

interface ItemProps {
  row: MappingRow;
  mayChange: boolean;
  onAsk: (ask: MappingAsk) => void;
}

function MappingButtons({ row, onAsk }: Omit<ItemProps, 'mayChange'>): JSX.Element {
  return (
    <S.RowActions>
      {/* Over a team only one role can be held, so there is nothing to change it to. */}
      {row.orgUnitId !== null ? null : (
        <Button
          variant="secondary"
          size="sm"
          aria-label={C.changeLabel(row.groupPath)}
          onClick={() => onAsk({ kind: 'change', row })}
        >
          {C.CHANGE.open}
        </Button>
      )}
      <Button
        variant="secondary"
        size="sm"
        aria-label={C.removeLabel(row.groupPath)}
        onClick={() => onAsk({ kind: 'remove', row })}
      >
        {C.REMOVE.open}
      </Button>
    </S.RowActions>
  );
}

function MappingItem({ row, mayChange, onAsk }: ItemProps): JSX.Element {
  return (
    <S.Row>
      <S.Name>{row.groupPath}</S.Name>
      <S.Value>
        <VisuallyHidden>{C.GIVES} </VisuallyHidden>
        {C.givenText(row.role, row.orgUnitId !== null, row.unitName)}
      </S.Value>
      {mayChange ? <MappingButtons row={row} onAsk={onAsk} /> : <S.Term>{C.IT_ADMIN_ONLY}</S.Term>}
    </S.Row>
  );
}

/** Each group and the role it gives: a line each, stacked on a phone. */
export function MappingList({ rows, roles, busy, onAsk }: MappingListProps): JSX.Element {
  return (
    <S.Rows aria-label={C.LIST_LABEL} aria-busy={busy || undefined}>
      {rows.map((row) => (
        <MappingItem key={row.id} row={row} mayChange={roles.includes(row.role)} onAsk={onAsk} />
      ))}
    </S.Rows>
  );
}
