'use client';

import { Button, Dialog } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX } from 'react';
import { Copyable } from '../../sign-in/_screen/Copyable';
import { Said, Stack } from '../../sign-in/_screen/styles';
import * as C from '../_copy/connect';
import { DONE } from '../_copy/screen';
import type { OutsideTool } from '../_state/tool';

/** What to enter at the tool, each part with a way to copy it. */
export function Addresses({ tool }: { tool: OutsideTool }): JSX.Element {
  return (
    <Stack>
      {C.ADDRESSES.map(({ part, label, copy }) => (
        <Copyable key={part} label={label} value={tool.platform[part]} copy={copy} />
      ))}
    </Stack>
  );
}

/**
 * The same in place of the form that was just sent. The dialog is still scrolled to the end of
 * that form and its button is gone, so this starts at the first address and takes the focus.
 */
export function NewAddresses({ tool }: { tool: OutsideTool }): JSX.Element {
  const start = useRef<HTMLDivElement>(null);
  useEffect(() => {
    start.current?.focus({ preventScroll: true });
    start.current?.scrollIntoView({ block: 'start' });
  }, []);
  return (
    <Said ref={start} tabIndex={-1} role="group" aria-label={C.addressesTitle(tool.name)}>
      <Addresses tool={tool} />
    </Said>
  );
}

export interface AddressesDialogProps {
  open: boolean;
  tool: OutsideTool;
  onClose: () => void;
}

export function AddressesDialog({ open, tool, onClose }: AddressesDialogProps): JSX.Element {
  return (
    <Dialog
      open={open}
      dividers
      title={C.addressesTitle(tool.name)}
      description={C.ADDRESSES_LEAD}
      onClose={onClose}
      actions={<Button onClick={onClose}>{DONE}</Button>}
    >
      <Addresses tool={tool} />
    </Dialog>
  );
}
