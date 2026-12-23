'use client';

import type { VideoUpload } from '@open-lms/contracts';
import {
  Breadcrumbs,
  ConfirmDialog,
  FileDrop,
  Notice,
  PageHeader,
  Spinner,
} from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, type JSX } from 'react';
import { ShellLink, VisuallyHidden } from '../../../_ui/parts';
import { coursePath } from '../_course/model';
import { Page } from '../_form/styles';
import { COURSES_PATH } from '../_list/list-state';
import { percentOf } from './amounts';
import { useCloseWarning, useHeldBack, useHeldLinks, useScreenOn } from './browser';
import type { DeskState, Stage, UploadDesk } from './desk';
import { Done } from './Done';
import { OpenUploads } from './OpenUploads';
import { Sending } from './Sending';
import * as S from './styles';
import { UPLOAD_COPY as C } from './upload-copy';
import { useDesk } from './useDesk';

export interface UploadScreenProps {
  course: { id: string; title: string; published: boolean };
  /** What the course opens before this upload. */
  has: 'nothing' | 'link' | 'video';
  open: readonly VideoUpload[];
}

// Anything a file picker calls a video, so that a .mov is explained and not just greyed out.
const ACCEPT = 'video/*,.mp4,.m4v,.webm';

function Header({ course, has }: Omit<UploadScreenProps, 'open'>): JSX.Element {
  const title = has === 'video' ? C.replace : C.upload;
  const trail = [
    { label: 'Courses', href: COURSES_PATH },
    { label: course.title, href: coursePath(course.id) },
    { label: title },
  ];
  return (
    <PageHeader
      title={title}
      description={has === 'video' ? C.replaceLead : C.lead}
      breadcrumbs={<Breadcrumbs items={trail} linkComponent={ShellLink} />}
    />
  );
}

function Choosing({ desk, state }: { desk: UploadDesk; state: DeskState }): JSX.Element {
  const { stage, problem } = state;
  if (stage.kind === 'starting') {
    return (
      <S.Body>
        <S.FileName>{stage.fileName}</S.FileName>
        <S.Buttons>
          <Spinner aria-hidden="true" />
          <S.Soft>{C.starting}</S.Soft>
        </S.Buttons>
      </S.Body>
    );
  }
  return (
    <S.Body>
      <FileDrop
        label={C.file}
        hint={C.hint}
        dropText={C.drop}
        buttonLabel={C.choose}
        accept={ACCEPT}
        error={problem ?? undefined}
        value={null}
        onChange={(file) => (file ? void desk.choose(file) : undefined)}
      />
      {state.open.length > 0 ? <S.Soft>{C.lastWins}</S.Soft> : null}
    </S.Body>
  );
}

const TENTH = 10;
/** What a screen reader hears: each tenth of the way, and every change of state. Not each percent. */
function saidOf({ stage, said }: DeskState): string {
  if (stage.kind === 'starting') {
    return C.starting;
  }
  if (stage.kind === 'paused') {
    return C.paused;
  }
  if (stage.kind !== 'sending') {
    return stage.kind === 'done' ? C.doneTitle : said;
  }
  const { phase, waiting } = stage.progress;
  if (waiting !== null) {
    return C[waiting];
  }
  const percent = percentOf(stage.progress);
  return phase === 'checking' ? C.checkingTitle : `${percent - (percent % TENTH)}% sent`;
}

function useQuestions(desk: UploadDesk, stage: Stage) {
  const router = useRouter();
  const [leaving, setLeaving] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  // Checking goes on without this page, so only sending is worth asking about.
  const sending =
    stage.kind === 'starting' || (stage.kind === 'sending' && stage.progress.phase === 'sending');
  useCloseWarning(sending);
  useHeldLinks(sending, setLeaving);
  useHeldBack(sending, setLeaving);
  useScreenOn(stage.kind === 'sending');
  const questions = (
    <>
      <ConfirmDialog
        open={leaving !== null}
        title={C.leaveTitle}
        message={C.leaveBody}
        confirmLabel={C.leave}
        cancelLabel={C.stay}
        onClose={() => setLeaving(null)}
        onConfirm={() => router.push(leaving ?? COURSES_PATH)}
      />
      <ConfirmDialog
        open={cancelling !== null}
        tone="danger"
        title={C.cancelTitle}
        message={C.cancelBody}
        confirmLabel={C.cancel}
        cancelLabel={C.keep}
        onClose={() => setCancelling(null)}
        onConfirm={() => {
          void desk.cancel(cancelling ?? '');
          setCancelling(null);
        }}
      />
    </>
  );
  return { questions, askCancel: setCancelling };
}

/** What the upload will change, for as long as that is still ahead. */
function Ahead({ course, has }: Omit<UploadScreenProps, 'open'>): JSX.Element {
  return (
    <>
      {has === 'link' ? <Notice tone="warning">{C.overLink}</Notice> : null}
      {course.published ? <Notice tone="info">{C.published}</Notice> : null}
    </>
  );
}

function Current(props: {
  desk: UploadDesk;
  state: DeskState;
  onCancel: (uploadId: string) => void;
}): JSX.Element {
  const { desk, state, onCancel } = props;
  const { stage } = state;
  if (stage.kind === 'done') {
    return <Done course={stage.course} />;
  }
  if (stage.kind !== 'sending' && stage.kind !== 'paused') {
    return <Choosing desk={desk} state={state} />;
  }
  return (
    <Sending
      stage={stage}
      onPause={desk.pause}
      onResume={() => void desk.resume()}
      onCancel={() => onCancel(stage.upload.uploadId)}
    />
  );
}

/** Uploads a video into a course, or a new file in place of the one it has. */
export function UploadScreen({ course, has, open }: UploadScreenProps): JSX.Element {
  const { desk, state } = useDesk(course.id, open);
  const { stage, problem } = state;
  const { questions, askCancel } = useQuestions(desk, stage);
  const running = stage.kind === 'sending' || stage.kind === 'paused' ? stage : null;
  const others = state.open.filter((upload) => upload.uploadId !== running?.upload.uploadId);
  return (
    <Page>
      <Header course={course} has={has} />
      {stage.kind === 'done' ? null : <Ahead course={course} has={has} />}
      {problem !== null && running ? (
        <div role="alert">
          <Notice tone="warning">{problem}</Notice>
        </div>
      ) : null}
      <Current desk={desk} state={state} onCancel={askCancel} />
      <OpenUploads uploads={others} onCancel={askCancel} />
      <VisuallyHidden role="status">{saidOf(state)}</VisuallyHidden>
      {questions}
    </Page>
  );
}
