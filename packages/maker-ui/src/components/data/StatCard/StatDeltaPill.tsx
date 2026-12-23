import type { JSX } from 'react';
import { SrOnly } from '../shared/SrOnly';
import { DeltaPill } from './StatCard.styles';
import { deltaView } from './statDelta';
import type { DeltaDirection } from './statDelta';
import type { StatDelta } from './StatCard.types';
import { TrendDownIcon, TrendUpIcon } from '../../../icons';
import type { MakerIconComponent } from '../../../icons';

const ARROWS: Record<DeltaDirection, MakerIconComponent | null> = {
  up: TrendUpIcon,
  down: TrendDownIcon,
  flat: null,
};

export interface StatDeltaPillProps {
  delta: StatDelta;
  locale?: string;
}

/** Toned change pill: the signed amount is visual; a full sentence is read instead. */
export function StatDeltaPill({ delta, locale }: StatDeltaPillProps): JSX.Element {
  const view = deltaView({ ...delta, locale });
  const Arrow = ARROWS[view.direction];
  return (
    <DeltaPill data-stat-delta="" data-tone={view.tone} data-direction={view.direction}>
      <span aria-hidden="true" style={{ display: 'contents' }}>
        {Arrow ? <Arrow size={12} strokeWidth={2.2} /> : null}
        {view.text}
      </span>
      <SrOnly>{view.srText}</SrOnly>
    </DeltaPill>
  );
}
