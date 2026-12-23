import type { SelectBaseProps } from './base.types';

/** A disabled or read-only field never takes a new value, even if its list is still open. */
export function isLocked(field: Pick<SelectBaseProps, 'disabled' | 'readOnly'>): boolean {
  return Boolean(field.disabled) || Boolean(field.readOnly);
}
