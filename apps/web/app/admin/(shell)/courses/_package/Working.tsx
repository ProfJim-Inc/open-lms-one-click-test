'use client';

import { Button, Spinner } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import { Meter } from '../_upload/Meter';
import * as U from '../_upload/styles';
import { PACKAGE_COPY as C } from './package-copy';
import type { Stage } from './run';
import * as S from './styles';

export type WorkingStage = Extract<Stage, { kind: 'looking' | 'saving' | 'sending' | 'checking' }>;

const Waiting = ({ text }: { text: string }): JSX.Element => (
  <S.Waiting>
    <Spinner aria-hidden="true" />
    <U.Soft>{text}</U.Soft>
  </S.Waiting>
);

/** The file on its way: looked into, sent, then checked by the LMS. */
export function Working(props: { stage: WorkingStage; onCancel: () => void }): JSX.Element {
  const { stage, onCancel } = props;
  const name = useRef<HTMLParagraphElement>(null);
  // The button that had focus is gone: first the file picker's, and later Cancel.
  useEffect(() => {
    if (document.activeElement === document.body) {
      name.current?.focus();
    }
  }, [stage.kind]);
  return (
    <U.Body>
      {stage.kind === 'checking' ? <U.Title>{C.checkingTitle}</U.Title> : null}
      <S.WorkingName ref={name} tabIndex={-1}>
        {stage.fileName}
      </S.WorkingName>
      {stage.kind === 'looking' ? <Waiting text={C.looking} /> : null}
      {stage.kind === 'saving' ? <Waiting text={C.saving} /> : null}
      {stage.kind === 'checking' ? <Waiting text={C.checkingBody} /> : null}
      {stage.kind === 'sending' ? (
        <>
          <Meter name={stage.fileName} sent={stage.sent} secondsLeft={stage.secondsLeft} />
          <U.Soft>{C.stayHere}</U.Soft>
          <U.Buttons>
            <Button variant="secondary" onClick={onCancel}>
              {C.cancel}
            </Button>
          </U.Buttons>
        </>
      ) : null}
    </U.Body>
  );
}
