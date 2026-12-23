'use client';

import type { JSX } from 'react';
import { LOW_NOTE } from './copy';
import { percentText, type ProgressBar } from './numbers';
import * as S from './styles';

export interface ProgressBarsProps {
  /** Names the list. */
  label: string;
  bars: readonly ProgressBar[];
  hrefOf: (bar: ProgressBar) => string;
  busy: boolean;
}

/** A link and a bar each. The words beside a bar say the same, so the bar is not read out. */
export function ProgressBars({ label, bars, hrefOf, busy }: ProgressBarsProps): JSX.Element {
  return (
    <S.Bars aria-label={label} aria-busy={busy || undefined}>
      {bars.map((bar) => (
        <S.Bar key={bar.id}>
          <S.BarText>
            <S.BarLink href={hrefOf(bar)}>{bar.title}</S.BarLink>
            <S.Small>{bar.caption}</S.Small>
          </S.BarText>
          {bar.percent === null ? null : (
            <>
              <S.Track aria-hidden="true">
                <span data-low={bar.low} style={{ width: `${bar.percent}%` }} />
              </S.Track>
              <S.Share>{percentText(bar.percent)}</S.Share>
            </>
          )}
        </S.Bar>
      ))}
    </S.Bars>
  );
}

/** The card's name, with what gold means when a bar on it is gold. */
export function BarsHead({ title, bars }: { title: string; bars: readonly ProgressBar[] }) {
  return (
    <S.CardHead>
      <S.CardTitle>{title}</S.CardTitle>
      {bars.some(({ low }) => low) ? <S.Small>{LOW_NOTE}</S.Small> : null}
    </S.CardHead>
  );
}
