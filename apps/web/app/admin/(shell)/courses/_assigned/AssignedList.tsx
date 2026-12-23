'use client';

import { Button, RowList } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { ASSIGN_COPY as C, showAllText } from './assign-copy';
import type { AssignedRow } from './model';
import * as S from './styles';
import type { Unassign } from './useUnassign';

/** How many are shown before "Show all": the page is about the course, not this list. */
export const SHOWN_FIRST = 5;

export interface AssignedListProps {
  rows: readonly AssignedRow[];
  more: boolean;
  unassign: Unassign;
}

/** The groups and teams that get the course, newest first. */
export function AssignedList({ rows, more, unassign }: AssignedListProps): JSX.Element {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, SHOWN_FIRST);
  return (
    <S.List ref={unassign.list} tabIndex={-1}>
      {rows.length === 0 ? (
        <S.Text>{C.empty}</S.Text>
      ) : (
        <RowList
          aria-label={C.list}
          items={shown.map((row) => ({
            key: row.id,
            title: row.name,
            caption: row.caption,
            badge: (
              <Button
                size="sm"
                variant="tertiary"
                aria-label={`${C.remove}: ${row.name}`}
                onClick={() => unassign.ask(row)}
              >
                {C.remove}
              </Button>
            ),
          }))}
        />
      )}
      {shown.length < rows.length ? (
        <Button size="sm" variant="secondary" onClick={() => setAll(true)}>
          {showAllText(rows.length)}
        </Button>
      ) : null}
      {more && all ? <S.Text>{C.more}</S.Text> : null}
    </S.List>
  );
}
