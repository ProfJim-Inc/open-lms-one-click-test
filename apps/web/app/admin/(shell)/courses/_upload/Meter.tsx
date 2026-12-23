'use client';

import type { JSX } from 'react';
import * as S from './styles';
import { percentOf, sentText, timeLeft, type Sent } from './amounts';

export interface MeterProps {
  /** What is being sent. */
  name: string;
  sent: Sent;
  secondsLeft: number | null;
  /** Nothing is moving right now. */
  still?: boolean;
}

/** How much of a file has gone, and how long the rest takes. */
export function Meter({ name, sent, secondsLeft, still = false }: MeterProps): JSX.Element {
  const percent = percentOf(sent);
  return (
    <>
      <S.Bar
        role="progressbar"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%, ${sentText(sent)}`}
        data-still={still}
      >
        <span style={{ width: `${percent}%` }} />
      </S.Bar>
      <S.Figures>
        <span>
          {percent}%, {sentText(sent)}
        </span>
        <span>{still ? '' : timeLeft(secondsLeft)}</span>
      </S.Figures>
    </>
  );
}
