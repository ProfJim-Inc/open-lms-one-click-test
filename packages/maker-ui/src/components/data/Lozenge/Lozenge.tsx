import type { JSX, ReactNode } from 'react';
import { LozengeDot, LozengeIcon, LozengeRoot, LozengeText } from './Lozenge.styles';
import type { LozengeProps } from './Lozenge.types';

function lead(icon: ReactNode, dot: boolean): ReactNode {
  if (icon) {
    return (
      <LozengeIcon data-lozenge-icon="" aria-hidden="true">
        {icon}
      </LozengeIcon>
    );
  }
  return dot ? <LozengeDot data-lozenge-dot="" aria-hidden="true" /> : null;
}

/** Status pill (v14 `.loz`): micro caps on a tone fill, with an optional dot or icon. */
export function Lozenge({
  tone = 'neutral',
  dot = false,
  icon,
  children,
  ...rest
}: LozengeProps): JSX.Element {
  return (
    <LozengeRoot {...rest} data-tone={tone}>
      {lead(icon, dot)}
      <LozengeText>{children}</LozengeText>
    </LozengeRoot>
  );
}
