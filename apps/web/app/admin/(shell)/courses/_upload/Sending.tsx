'use client';

import { Button, Notice, Spinner } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { Stage } from './desk';
import { Meter } from './Meter';
import * as S from './styles';
import { UPLOAD_COPY as C } from './upload-copy';

type Running = Extract<Stage, { kind: 'sending' | 'paused' }>;

export interface SendingProps {
  stage: Running;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
}

/** What the person should know besides the figures, when there is something. */
function standingOf({ kind, progress }: Running): string {
  if (kind === 'paused') {
    return C.paused;
  }
  return progress.waiting === null ? C.stayHere : C[progress.waiting];
}

function Checking({ stage }: Pick<SendingProps, 'stage'>): JSX.Element {
  const { waiting } = stage.progress;
  return (
    <S.Body>
      <S.Title>{C.checkingTitle}</S.Title>
      <S.FileName>{stage.upload.fileName}</S.FileName>
      <S.Buttons>
        <Spinner aria-hidden="true" />
        <S.Soft>{C.checkingBody}</S.Soft>
      </S.Buttons>
      {waiting ? <Notice tone="warning">{C[waiting]}</Notice> : null}
    </S.Body>
  );
}

/** The file on its way: how much has gone, how long is left, and what can be done about it. */
export function Sending({ stage, onPause, onResume, onCancel }: SendingProps): JSX.Element {
  const { kind, upload, progress } = stage;
  if (kind === 'sending' && progress.phase === 'checking') {
    return <Checking stage={stage} />;
  }
  return (
    <S.Body>
      <S.FileName>{upload.fileName}</S.FileName>
      <Meter
        name={upload.fileName}
        sent={progress}
        secondsLeft={stage.secondsLeft}
        still={kind === 'paused' || progress.waiting !== null}
      />
      {progress.waiting !== null && kind === 'sending' ? (
        <Notice tone="warning">{standingOf(stage)}</Notice>
      ) : (
        <S.Soft>{standingOf(stage)}</S.Soft>
      )}
      <S.Buttons>
        {kind === 'paused' ? (
          <Button onClick={onResume}>{C.carryOn}</Button>
        ) : (
          <Button variant="secondary" onClick={onPause}>
            {C.pause}
          </Button>
        )}
        <Button variant="tertiary" onClick={onCancel}>
          {C.cancel}
        </Button>
      </S.Buttons>
    </S.Body>
  );
}
