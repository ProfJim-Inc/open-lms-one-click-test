import type { JSX } from 'react';
import { PanelInner, PanelOuter } from './PanelCard.styles';
import type { PanelCardProps } from './PanelCard.types';

/** Maker's panel: a flat card inside a spacing wrapper that fills its grid cell. */
export function PanelCard(props: PanelCardProps): JSX.Element {
  const { children, innerSx, outerSx, ...inner } = props;
  return (
    <PanelOuter sx={outerSx} data-panel-card="">
      <PanelInner {...inner} sx={innerSx}>
        {children}
      </PanelInner>
    </PanelOuter>
  );
}
