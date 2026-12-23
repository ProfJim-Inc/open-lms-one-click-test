import type { JSX } from 'react';
import { MeterTrack } from './Meter.styles';
import type { MeterProps } from './Meter.types';

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** A thin bar for a share that words beside it say too; hidden from assistive tech. */
export function Meter({ value, ...rest }: MeterProps): JSX.Element {
  return (
    <MeterTrack aria-hidden="true" {...rest}>
      <i style={{ width: `${clamp(value) * 100}%` }} />
    </MeterTrack>
  );
}
