'use client';

import { FileDrop, Notice } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import { percentOf } from '../_upload/amounts';
import { PACKAGE_COPY as C } from './package-copy';
import type { PackageState, Stage } from './run';
import * as S from './styles';

const ACCEPT = '.zip,application/zip,application/x-zip-compressed';

/** Why the last file was not added. Focus comes here, since what had it is gone. */
export function Refused({ fileName, reasons }: NonNullable<PackageState['refused']>): JSX.Element {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <Notice tone="warning">
      <S.RefusedTitle ref={title} tabIndex={-1}>
        {C.refused(fileName)}
      </S.RefusedTitle>
      {reasons.length === 1 ? (
        <S.Reason>{reasons[0]}</S.Reason>
      ) : (
        <S.Reasons>
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </S.Reasons>
      )}
    </Notice>
  );
}

interface ChoosingProps {
  onChoose: (file: File) => void;
  /** The button that had focus went with the upload that was cancelled. */
  takeFocus: boolean;
}

/** Where a zip is dropped or chosen. */
export function Choosing({ onChoose, takeFocus }: ChoosingProps): JSX.Element {
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takeFocus) {
      area.current?.focus();
    }
  }, [takeFocus]);
  return (
    <S.Area ref={area} tabIndex={-1}>
      <FileDrop
        label={C.file}
        hint={C.hint}
        dropText={C.drop}
        buttonLabel={C.choose}
        accept={ACCEPT}
        messages={{ type: (file) => C.notZip(file.name) }}
        value={null}
        onChange={(file) => (file ? onChoose(file) : undefined)}
      />
    </S.Area>
  );
}

const TENTH = 10;
/** What a screen reader hears: each tenth of the way, and every change of state. Not each percent. */
export function saidOf(stage: Stage, said: string): string {
  switch (stage.kind) {
    case 'looking':
      return C.looking;
    case 'saving':
      return C.saving;
    case 'sending': {
      const percent = percentOf(stage.sent);
      return `${percent - (percent % TENTH)}% sent`;
    }
    case 'checking':
      return C.checkingTitle;
    default:
      return said;
  }
}
