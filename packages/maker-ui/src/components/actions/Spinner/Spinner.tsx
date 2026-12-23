import type { JSX } from 'react';
import { useReducedMotion } from '../../../hooks';
import { SpinnerLabel, SpinnerRing, SpinnerRoot } from './Spinner.styles';
import type { SpinnerProps } from './Spinner.types';

/** Maker loading ring in the current text colour; static under reduced motion. */
export function Spinner({ size = 'xs', label, className }: SpinnerProps): JSX.Element {
  const reduced = useReducedMotion();
  const a11y = label ? { role: 'status' } : { 'aria-hidden': true };
  return (
    <SpinnerRoot className={className} data-static={reduced || undefined} {...a11y}>
      <SpinnerRing size={size} data-spinner-ring="" />
      {label ? <SpinnerLabel>{label}</SpinnerLabel> : null}
    </SpinnerRoot>
  );
}
