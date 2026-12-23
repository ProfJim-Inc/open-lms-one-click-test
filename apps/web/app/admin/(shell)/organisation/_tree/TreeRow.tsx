'use client';

import type { OrgUnit } from '@open-lms/contracts';
import {
  AlertIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  Spinner,
} from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { peopleNumber, ROW_COPY, rowWords } from '../_copy/org-tree';
import type { GroupRow, UnitRow } from './rows';
import { Chevron, RowBox, RowCount, RowName } from './styles';

interface RowProps {
  /** Whether this row holds the tree's one tab stop. */
  tabStop: boolean;
  onChoose: () => void;
}

export interface UnitTreeRowProps extends RowProps {
  row: UnitRow;
  unit: OrgUnit;
  selected: boolean;
  busy: boolean;
  onToggle: () => void;
}

export function UnitTreeRow(props: UnitTreeRowProps): JSX.Element {
  const { row, unit, selected, busy, tabStop, onChoose, onToggle } = props;
  const words = rowWords(unit);
  return (
    <RowBox
      role="treeitem"
      level={row.level}
      data-row={row.key}
      aria-level={row.level}
      aria-posinset={row.posinset}
      aria-setsize={row.setsize}
      aria-expanded={row.expanded ?? undefined}
      aria-selected={selected}
      aria-busy={busy || undefined}
      tabIndex={tabStop ? 0 : -1}
      onClick={onChoose}
    >
      <Chevron
        aria-hidden
        onClick={(event) => {
          if (row.expanded !== null) {
            event.stopPropagation();
            onToggle();
          }
        }}
      >
        {row.expanded === true ? <ChevronDownIcon /> : null}
        {row.expanded === false ? <ChevronRightIcon /> : null}
      </Chevron>
      <RowName>{unit.name}</RowName>
      {/* The row's name is what it shows, with words around it, so asking for it by voice works. */}
      <RowCount>
        <VisuallyHidden>{words.kind}</VisuallyHidden>
        {peopleNumber(unit.memberCount)}
        <VisuallyHidden>{words.people}</VisuallyHidden>
      </RowCount>
    </RowBox>
  );
}

const ROW_ICONS = { loading: <Spinner />, failed: <AlertIcon />, more: <PlusIcon /> };

/** A group that is loading, failed, or has more units: a row, because a tree may hold nothing else. */
export function GroupTreeRow({
  row,
  tabStop,
  onChoose,
}: RowProps & { row: GroupRow }): JSX.Element {
  return (
    <RowBox
      role="treeitem"
      level={row.level}
      data-row={row.key}
      aria-level={row.level}
      aria-selected={false}
      aria-disabled={row.kind === 'loading' || undefined}
      tabIndex={tabStop ? 0 : -1}
      onClick={onChoose}
    >
      <Chevron aria-hidden>{ROW_ICONS[row.kind]}</Chevron>
      <RowName>{ROW_COPY[row.kind]}</RowName>
    </RowBox>
  );
}
