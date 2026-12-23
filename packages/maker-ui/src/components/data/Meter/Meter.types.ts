import type { HTMLAttributes } from 'react';

export interface MeterProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The filled part, from 0 to 1 (clamped). */
  value: number;
}
