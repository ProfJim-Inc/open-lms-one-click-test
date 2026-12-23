'use client';

import { Button, Dialog, Notice } from '@open-lms/maker-ui';
import type { JSX, ReactNode } from 'react';
import { Stack } from '../../_assigned/styles';
import { COPY as C } from './copy';

export interface SaveDialogProps {
  title: string;
  description?: string;
  saveLabel: string;
  savingLabel: string;
  saving: boolean;
  problem: string | null;
  onSave: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** A dialog that saves one thing, and says why when it could not. */
export function SaveDialog(props: SaveDialogProps): JSX.Element {
  const { title, description, saveLabel, savingLabel, saving, problem, onSave, onClose } = props;
  return (
    <Dialog
      open
      title={title}
      description={description}
      busy={saving}
      onClose={onClose}
      actions={
        <>
          <Button variant="tertiary" disabled={saving} onClick={onClose}>
            {C.cancel}
          </Button>
          <Button loading={saving} busyLabel={savingLabel} onClick={onSave}>
            {saveLabel}
          </Button>
        </>
      }
    >
      <Stack>
        {props.children}
        <div role="alert">{problem ? <Notice tone="warning">{problem}</Notice> : null}</div>
      </Stack>
    </Dialog>
  );
}
