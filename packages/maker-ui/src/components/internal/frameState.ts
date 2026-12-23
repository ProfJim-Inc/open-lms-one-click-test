import type { ReactNode } from 'react';

interface FieldFlags {
  error?: ReactNode;
  disabled?: boolean;
  readOnly?: boolean;
}

/** Data attributes that drive the frame's error, disabled and read-only looks. */
export function frameState({ error, disabled, readOnly }: FieldFlags) {
  return {
    'data-invalid': Boolean(error) || undefined,
    'data-disabled': disabled || undefined,
    'data-readonly': readOnly || undefined,
  };
}
