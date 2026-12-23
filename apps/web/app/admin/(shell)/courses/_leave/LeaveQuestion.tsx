'use client';

import { ConfirmDialog, type ConfirmDialogProps } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, type JSX } from 'react';
import { COURSES_PATH } from '../_list/list-state';
import { CONTENT_COPY as C } from '../_modules/content-copy';
import { useCloseWarning, useHeldBack, useHeldLinks } from '../_upload/browser';

type Wording = Pick<ConfirmDialogProps, 'title' | 'message' | 'confirmLabel' | 'cancelLabel'>;

export interface LeaveQuestionProps extends Wording {
  /** Runs when the answer is to leave, before the page goes. */
  onLeave?: () => void;
}

/** Asks before the page is left, for as long as it is shown. */
export function LeaveQuestion({ onLeave, ...wording }: LeaveQuestionProps): JSX.Element {
  const router = useRouter();
  const [leaving, setLeaving] = useState<string | null>(null);
  useCloseWarning(true);
  useHeldLinks(true, setLeaving);
  useHeldBack(true, setLeaving);
  return (
    <ConfirmDialog
      open={leaving !== null}
      {...wording}
      onClose={() => setLeaving(null)}
      onConfirm={() => {
        onLeave?.();
        router.push(leaving ?? COURSES_PATH);
      }}
    />
  );
}

export interface LeaveUnsavedProps {
  isSaving: boolean;
  leave: () => void;
}

/** Asks before the page is left with changes that are not saved. */
export function LeaveUnsaved({ isSaving, leave }: LeaveUnsavedProps): JSX.Element {
  return (
    <LeaveQuestion
      title={isSaving ? C.leaveSavingTitle : C.leaveTitle}
      message={isSaving ? C.leaveSavingBody : C.leaveBody}
      confirmLabel={C.leave}
      cancelLabel={C.stay}
      onLeave={leave}
    />
  );
}
