'use client';

import { Button, PlusIcon } from '@open-lms/maker-ui';
import type { JSX } from 'react';

/** The way to add to a card's list, in the card's heading. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }): JSX.Element {
  return (
    <Button variant="secondary" startIcon={<PlusIcon />} onClick={onClick}>
      {label}
    </Button>
  );
}
