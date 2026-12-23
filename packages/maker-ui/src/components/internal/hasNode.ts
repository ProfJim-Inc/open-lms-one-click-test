import type { ReactNode } from 'react';

/** True unless a slot is null or undefined, so a numeric 0 still renders. */
export function hasNode(node: ReactNode): boolean {
  return node !== null && node !== undefined;
}
