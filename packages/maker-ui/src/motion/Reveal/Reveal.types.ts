import type { ReactNode } from 'react';

export interface RevealProps {
  children?: ReactNode;
  /** Position in a staggered sequence; delays the reveal by `index` stagger steps. */
  index?: number;
  className?: string;
}

export interface RevealGroupProps {
  children?: ReactNode;
  /** Most stagger steps before later children reveal together (v14 caps at 4). */
  maxSteps?: number;
  className?: string;
}
