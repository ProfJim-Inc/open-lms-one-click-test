'use client';

import { ConfirmDialog } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import type { Changes } from '../../sign-in/_screen/useChanges';
import { removeToolAction } from '../_actions/actions';
import type { RemoveResult } from '../_actions/tools';
import { reasonText } from '../_copy/reasons';
import * as C from '../_copy/screen';
import type { OutsideTool } from '../_state/tool';

export interface RemoveToolProps {
  open: boolean;
  tool: OutsideTool;
  changes: Changes;
  onClose: () => void;
}

/** Removes a tool, after saying what stops with it. */
export function RemoveTool({ open, tool, changes, onClose }: RemoveToolProps): JSX.Element {
  const confirm = async (): Promise<void> => {
    const result = await changes.run<RemoveResult>(() => removeToolAction(tool.id));
    onClose();
    if (result?.kind === 'removed') {
      changes.say({ tone: 'done', text: C.SAID.removed });
    } else if (result?.kind === 'refused') {
      changes.say({
        tone: 'problem',
        text: reasonText(result.reason, result.requestId),
        unsure: result.reason === 'unreachable',
      });
    }
  };
  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={C.removeTitle(tool.name)}
      message={C.REMOVE_TEXT}
      confirmLabel={C.REMOVE_CONFIRM}
      loading={changes.pending}
      onClose={onClose}
      onConfirm={() => void confirm()}
    />
  );
}
