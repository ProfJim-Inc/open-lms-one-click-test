'use client';

import type { LearningDay } from '@open-lms/contracts';
import type { JSX } from 'react';
import { ACTIVITY } from './copy';
import * as S from './styles';

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dayText = (value: string | number): string => DAY.format(new Date(value));

const TIME = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

const PLOT_HEIGHT = 220;

/** A few days named under the chart, evenly apart and ending today; more would crowd it. */
const LABELS = 4;
function labelled(daily: readonly LearningDay[]): string[] {
  const step = Math.floor(daily.length / LABELS) || 1;
  return daily.filter((_, at) => (daily.length - 1 - at) % step === 0).map(({ to }) => to);
}

export interface ActivityChartProps {
  daily: readonly LearningDay[];
  busy: boolean;
}

/** Courses completed and people enrolled on each day of the period, also as a table. */
export function ActivityChart({ daily, busy }: ActivityChartProps): JSX.Element {
  const last = daily.at(-1);
  const quiet = daily.every(({ enrolled, completed }) => enrolled + completed === 0);
  return (
    <S.ActivityCard
      title={ACTIVITY.title}
      description={last && ACTIVITY.daysEnd(TIME.format(new Date(last.to)))}
      data={quiet ? [] : daily}
      xKey="to"
      xLabel={ACTIVITY.day}
      series={ACTIVITY.series}
      formatX={dayText}
      wholeNumbers
      xTicks={labelled(daily)}
      height={PLOT_HEIGHT}
      emptyState={ACTIVITY.none}
      className={busy ? 'is-busy' : undefined}
    />
  );
}
