'use client';

import type { ImportCheckResponse, ImportRow } from '@open-lms/contracts';
import { Button, Notice } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import * as C from '../_copy/import';
import { hasMarks, leftOutRows, saveCsv } from './csv-file';
import { LineList } from './LineList';
import * as S from './styles';

const COUNTED = ['new', 'existing', 'refused'] as const;

export const refusedRows = ({ rows }: ImportCheckResponse): ImportRow[] =>
  rows.filter(({ outcome }) => outcome === 'refused');

export function GetLeftOut(props: { check: ImportCheckResponse; label: string }): JSX.Element {
  const { check, label } = props;
  return (
    <Button
      variant="secondary"
      onClick={() => saveCsv(C.LEFT_OUT_FILE, leftOutRows(refusedRows(check)))}
    >
      {label}
    </Button>
  );
}

export const AboutMarks = ({ check }: { check: ImportCheckResponse }): JSX.Element | null =>
  hasMarks(refusedRows(check)) ? <S.Soft>{C.MARKED}</S.Soft> : null;

/** What to look at before going on, when there is something. */
function Warnings({ check }: { check: ImportCheckResponse }): JSX.Element {
  const { encoding, ignoredColumns } = check;
  return (
    <>
      {encoding === 'windows-1252' ? <Notice tone="warning">{C.GUESSED_LETTERS}</Notice> : null}
      {ignoredColumns.length > 0 ? (
        <Notice tone="neutral">{C.ignoredCopy(ignoredColumns)}</Notice>
      ) : null}
    </>
  );
}

function Lists({ check }: { check: ImportCheckResponse }): JSX.Element {
  const { counts, rows } = check;
  const of = (outcome: ImportRow['outcome']) => rows.filter((row) => row.outcome === outcome);
  return (
    <>
      {counts.refused > 0 ? (
        <LineList
          title={C.REFUSED_TITLE}
          about={C.REFUSED_ABOUT}
          action={<GetLeftOut check={check} label={C.GET_REFUSED} />}
          note={<AboutMarks check={check} />}
          rows={of('refused')}
          total={counts.refused}
        />
      ) : null}
      {counts.new > 0 ? <LineList title={C.NEW_TITLE} rows={of('new')} total={counts.new} /> : null}
      {counts.existing > 0 ? (
        <LineList
          title={C.EXISTING_TITLE}
          about={C.EXISTING_ABOUT}
          rows={of('existing')}
          total={counts.existing}
        />
      ) : null}
    </>
  );
}

export interface CheckedProps {
  file: string;
  check: ImportCheckResponse;
  onImport: () => void;
  onAnother: () => void;
}

/** What an import of the file will do, before it does it. */
export function Checked({ file, check, onImport, onAnother }: CheckedProps): JSX.Element {
  const { counts } = check;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <>
      <S.Panel>
        <S.Title ref={title} tabIndex={-1}>
          {file}
        </S.Title>
        <S.Counts aria-label={C.COUNTS_LABEL}>
          {COUNTED.map((what) => (
            <li key={what}>
              <S.Count>{counts[what].toLocaleString('en-US')}</S.Count>{' '}
              <S.Soft as="span">{C.COUNT_COPY[what]}</S.Soft>
            </li>
          ))}
        </S.Counts>
        <Warnings check={check} />
        <Notice tone="info">{counts.new > 0 ? C.NO_EMAILS_SENT : C.NOBODY_NEW}</Notice>
        <S.Buttons>
          {counts.new > 0 ? <Button onClick={onImport}>{C.importLabel(counts)}</Button> : null}
          <Button variant={counts.new > 0 ? 'tertiary' : 'primary'} onClick={onAnother}>
            {C.CHOOSE_ANOTHER}
          </Button>
        </S.Buttons>
      </S.Panel>
      <Lists check={check} />
    </>
  );
}
