'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useId, type FormEvent, type JSX, type ReactNode } from 'react';
import type { UnitChange } from '../_unit/useUnitChange';
import { Stack } from '../_tree/styles';
import { ChangeError } from './ChangeError';

interface ChangeDialogProps {
  title: string;
  description?: string;
  submitLabel: string;
  /** True while there is nothing to send yet. */
  notReady?: boolean;
  change: UnitChange;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** A dialog around one change to the tree. Nothing closes it while the change is on its way. */
export function ChangeDialog(props: ChangeDialogProps): JSX.Element {
  const { title, description, submitLabel, notReady, change, onSubmit, onClose, children } = props;
  const form = useId();
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!notReady) {
      onSubmit();
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      busy={change.busy}
      title={title}
      description={description}
      actions={
        <>
          <Button variant="tertiary" disabled={change.busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={form} loading={change.busy} disabled={notReady}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={form} noValidate onSubmit={submit}>
        <Stack>
          {children}
          <ChangeError error={change.error} />
        </Stack>
      </form>
    </Dialog>
  );
}
