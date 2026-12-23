'use client';

import { Button } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { TouchSized } from '../../../_list/TouchSized';

export interface RemoveButtonProps {
  /** Says what is removed and from whom, since every row's button reads "Remove". */
  label: string;
  loading: boolean;
  onRemove: () => void;
}

/** Remove, on a row of people who hold a role: small in a wide page, a thumb's size on a phone. */
export function RemoveButton({ label, loading, onRemove }: RemoveButtonProps): JSX.Element {
  return (
    <TouchSized>
      {(touch) => (
        <Button
          variant="secondary"
          size={touch ? 'lg' : 'sm'}
          aria-label={label}
          loading={loading}
          onClick={onRemove}
        >
          Remove
        </Button>
      )}
    </TouchSized>
  );
}
