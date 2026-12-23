import type { ChartCardProps } from '../ChartFrame/ChartFrame.types';

export interface BarChartCardProps extends ChartCardProps {
  /** X value whose bars draw in the lighter "current" tint (v14 `.bar.today`); single series only. */
  highlightX?: string | number;
  /** Stack series instead of grouping them. */
  stacked?: boolean;
}
