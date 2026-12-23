import type { JSX } from 'react';
import { makerTokens } from '../../theme/tokens';
import { Skeleton } from './Skeleton';
import {
  PresetBar,
  PresetBars,
  PresetCard,
  PresetRow,
  PresetStack,
  PresetTableRow,
  STAT_CARD_ROWS,
  STAT_VALUE,
  StatCardFrame,
  StatCardTop,
} from './SkeletonPresets.styles';

// Bar heights (% of the plot) for the chart preset; a fixed table keeps renders stable.
const BAR_HEIGHTS = [46, 72, 58, 88, 64, 40, 76, 52, 68, 84, 36, 60];
const range = (n: number): number[] => Array.from({ length: Math.max(0, n) }, (_, i) => i);

/** Stat card in the v14 anatomy: label + icon tile, value, note. */
function StatCard(): JSX.Element {
  return (
    <StatCardFrame data-stat-card="skeleton">
      <StatCardTop>
        <Skeleton variant="text" width="45%" />
        <Skeleton
          width={STAT_CARD_ROWS.top}
          height={STAT_CARD_ROWS.top}
          radius={makerTokens.corner.controlMd}
        />
      </StatCardTop>
      <Skeleton width="60%" height={STAT_VALUE.fontSize} />
      <Skeleton variant="text" width="35%" />
    </StatCardFrame>
  );
}

export interface TableRowsProps {
  rows?: number;
  columns?: number;
}

/** Table: a header row plus `rows` body rows of `columns` cells. */
function TableRows({ rows = 5, columns = 4 }: TableRowsProps): JSX.Element {
  return (
    <div>
      {range(rows + 1).map((row) => (
        <PresetTableRow key={row} data-skeleton-row="">
          {range(columns).map((col) => (
            <Skeleton key={col} variant="text" height={row === 0 ? 10 : 12} />
          ))}
        </PresetTableRow>
      ))}
    </div>
  );
}

export interface ChartProps {
  bars?: number;
}

/** Bar chart card: title, then `bars` bars of varied height. */
function Chart({ bars = 7 }: ChartProps): JSX.Element {
  return (
    <PresetCard>
      <Skeleton variant="text" width="30%" />
      <PresetBars>
        {range(bars).map((i) => (
          <PresetBar key={i} data-skeleton-bar="">
            <Skeleton width="min(48px, 70%)" height={`${BAR_HEIGHTS[i % BAR_HEIGHTS.length]}%`} />
          </PresetBar>
        ))}
      </PresetBars>
    </PresetCard>
  );
}

/** Generic content card: title and three text lines. */
function Card(): JSX.Element {
  return (
    <PresetCard>
      <Skeleton variant="text" width="40%" height={16} />
      <Skeleton variant="text" lines={3} />
    </PresetCard>
  );
}

export interface ListRowsProps {
  rows?: number;
}

/** List: avatar plus two text lines per row. */
function ListRows({ rows = 4 }: ListRowsProps): JSX.Element {
  return (
    <PresetStack>
      {range(rows).map((row) => (
        <PresetRow key={row} data-skeleton-row="">
          <Skeleton variant="circle" width={36} />
          <PresetStack>
            <Skeleton variant="text" lines={2} />
          </PresetStack>
        </PresetRow>
      ))}
    </PresetStack>
  );
}

/** Page header: title and one subtitle line. */
function PageHeader(): JSX.Element {
  return (
    <PresetStack style={{ width: 'min(380px, 100%)' }}>
      <Skeleton width="70%" height={28} />
      <Skeleton variant="text" width="90%" />
    </PresetStack>
  );
}

/** Layout presets built from Skeleton; each matches the shape of the real component. */
export const SkeletonPresets = { StatCard, TableRows, Chart, Card, ListRows, PageHeader };
