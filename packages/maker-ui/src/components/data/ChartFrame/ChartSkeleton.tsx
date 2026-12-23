import { styled } from '@mui/material/styles';
import type { JSX } from 'react';
import { Skeleton } from '../../../motion/Skeleton';
import { ChartActions, ChartCard, ChartHeader, ChartHeading } from './ChartFrame.styles';

// The chart card while it loads: the same frame, header rows and plot height as the loaded card,
// so the page under it never jumps when the data lands.

/** Bar heights in percent, varied so the placeholder reads as a chart. */
const BAR_HEIGHTS = [45, 70, 55, 85, 60, 75, 50];

const Bars = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'space-around',
  gap: theme.spacing(2),
  minWidth: 0,
}));

const Bar = styled('div')({
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  flex: 1,
  height: '100%',
});

export interface ChartSkeletonProps {
  height: number;
  /** A description line sits under the title. */
  described: boolean;
  className?: string;
}

/** Title (21px) and description (18px) rows, the Show data button, and `height` of bars. */
export function ChartSkeleton({ height, described, className }: ChartSkeletonProps): JSX.Element {
  return (
    <ChartCard as="div" className={className} data-chart-frame="" aria-hidden="true">
      <ChartHeader as="div">
        <ChartHeading data-chart-skeleton-heading="">
          <Skeleton width={120} height={21} />
          {described ? <Skeleton width={80} height={18} /> : null}
        </ChartHeading>
        <ChartActions>
          <Skeleton width={86} height={32} radius={8} />
        </ChartActions>
      </ChartHeader>
      <Bars data-chart-skeleton-plot="" style={{ height }}>
        {BAR_HEIGHTS.map((barHeight, index) => (
          <Bar key={index} data-skeleton-bar="">
            <Skeleton width="min(48px, 70%)" height={`${barHeight}%`} />
          </Bar>
        ))}
      </Bars>
    </ChartCard>
  );
}
