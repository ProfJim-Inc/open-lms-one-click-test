'use client';

import type { LearningPath } from '@open-lms/contracts';
import { ConfirmDialog } from '@open-lms/maker-ui';
import { useRouter } from 'next/navigation';
import { useState, type JSX } from 'react';
import { deletePathAction } from '../_actions/actions';
import { pathFailure } from '../_copy/reasons';
import { PATHS_PATH } from '../_list/list-state';

const COPY = {
  confirm: 'Delete',
  body: 'The courses in it stay. This cannot be undone.',
  assigned: 'This path is assigned to people, so it was not deleted. Take it from them first.',
  assignedAskAdmin:
    'This path is assigned to people, so it was not deleted. Ask an admin to take it from them first.',
} as const;

const NO_ANSWER = { kind: 'unreachable' } as const;

export interface DeletePathProps {
  path: Pick<LearningPath, 'id' | 'title'>;
  /** Whether this person can take the path from people themselves. */
  canAssign: boolean;
  open: boolean;
  onClose: () => void;
  /** Why it was not deleted, or null as the question is asked again. */
  onProblem: (problem: string | null) => void;
}

/** Asks before deleting a path that nobody has. The API refuses one that people have. */
export function DeletePath({
  path,
  canAssign,
  open,
  onClose,
  onProblem,
}: DeletePathProps): JSX.Element {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const remove = async (): Promise<void> => {
    setBusy(true);
    onProblem(null);
    const result = await deletePathAction(path.id).catch(() => NO_ANSWER);
    if (result.kind === 'done' || result.kind === 'gone') {
      router.push(PATHS_PATH);
      return;
    }
    setBusy(false);
    onClose();
    onProblem(pathFailure(result, canAssign ? COPY.assigned : COPY.assignedAskAdmin));
  };
  return (
    <ConfirmDialog
      open={open}
      title={`Delete ${path.title}?`}
      message={COPY.body}
      confirmLabel={COPY.confirm}
      tone="danger"
      loading={busy}
      onClose={onClose}
      onConfirm={() => void remove()}
    />
  );
}
