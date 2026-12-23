'use client';

import { ConfirmDialog } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { removeMappingAction } from '../_actions/actions';
import * as C from '../_copy/mappings';
import type { MappingRow } from '../_state/load';
import { problemOf, type Changes } from './useChanges';

export interface RemoveMappingProps {
  open: boolean;
  /** Null until a mapping was asked about. */
  row: MappingRow | null;
  changes: Changes;
  onClose: () => void;
}

/** Removes a mapping, after saying what goes with it. */
export function RemoveMapping(props: RemoveMappingProps): JSX.Element | null {
  const { open, row, changes, onClose } = props;
  if (row === null) {
    return null;
  }
  const confirm = async (): Promise<void> => {
    const result = await changes.run(() => removeMappingAction(row.id));
    onClose();
    if (result?.kind === 'removed') {
      changes.say({ tone: 'done', text: C.DONE.removed });
    } else if (result?.kind === 'refused') {
      changes.say(problemOf(result));
    }
  };
  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={C.removeTitle(row.groupPath)}
      message={C.removeText(row.role)}
      confirmLabel={C.REMOVE.confirm}
      loading={changes.pending}
      onClose={onClose}
      onConfirm={() => void confirm()}
    />
  );
}
