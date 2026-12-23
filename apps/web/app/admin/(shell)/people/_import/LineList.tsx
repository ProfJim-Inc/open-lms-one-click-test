'use client';

import type { ImportRow } from '@open-lms/contracts';
import { Button } from '@open-lms/maker-ui';
import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react';
import * as C from '../_copy/import';
import { LEARNER } from '../_copy/roles';
import * as S from './styles';

const FIRST = 10;
const STEP = 100;

export interface LineListProps {
  title: string;
  about?: string;
  /** At the end of the heading. */
  action?: ReactNode;
  /** Between the heading and the lines. */
  note?: ReactNode;
  rows: readonly ImportRow[];
  /** How many lines of this kind the file has. The check does not answer with all of them. */
  total: number;
}

// Someone added without a role is a learner. For any other line it is only what the file says.
const restOf = ({ team, role, outcome }: ImportRow): string =>
  [role || (outcome === 'new' ? LEARNER : ''), team].filter(Boolean).join(' · ');

/** What a line says of a person, and why it cannot be used when it cannot. */
function LineOf({ row, focused }: { row: ImportRow; focused: boolean }): JSX.Element {
  const item = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focused) {
      item.current?.focus();
    }
  }, [focused]);
  const lead = row.displayName || row.email || C.EMPTY_LINE;
  return (
    <S.Line ref={item} tabIndex={focused ? -1 : undefined}>
      <S.LineNumber>{C.lineLabel(row.line)}</S.LineNumber>
      <S.Who>
        <b>{lead}</b>
        {row.displayName && row.email ? <span>{row.email}</span> : null}
      </S.Who>
      <S.Who>
        {row.reason ? <b>{C.REASONS[row.reason]}</b> : null}
        {restOf(row) ? <span>{restOf(row)}</span> : null}
      </S.Who>
    </S.Line>
  );
}

/** Some lines of the file, the first few until more are asked for. */
export function LineList(props: LineListProps): JSX.Element {
  const { title, about, action, note, rows, total } = props;
  const [shown, setShown] = useState(FIRST);
  const more = Math.min(STEP, rows.length - shown);
  // After the first ones, the line that follows them takes the focus of the button.
  const next = shown > FIRST ? shownBefore(shown) : null;
  return (
    <S.Panel role="region" aria-label={title}>
      <S.HeadingRow>
        <S.Heading>
          <S.Title>{title}</S.Title>
          {about ? <S.Soft>{about}</S.Soft> : null}
        </S.Heading>
        {action}
      </S.HeadingRow>
      {note}
      <S.Lines aria-label={title}>
        {rows.slice(0, shown).map((row, at) => (
          <LineOf key={row.line} row={row} focused={at === next} />
        ))}
      </S.Lines>
      {more > 0 ? (
        <S.Buttons>
          <Button variant="secondary" onClick={() => setShown(shown + more)}>
            {C.showMore(more)}
          </Button>
        </S.Buttons>
      ) : null}
      {more <= 0 && total > rows.length ? <S.Soft>{C.notShown(total - rows.length)}</S.Soft> : null}
    </S.Panel>
  );
}

const shownBefore = (shown: number): number =>
  FIRST + Math.floor((shown - FIRST - 1) / STEP) * STEP;
