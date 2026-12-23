import type { ChartCardProps } from '../ChartFrame/ChartFrame.types';

export interface LineChartCardProps extends ChartCardProps {
  /** Line interpolation. Defaults to monotone. */
  curve?: 'monotone' | 'linear' | 'step';
  /** The values are counts, so the value axis has no ticks between whole numbers. */
  wholeNumbers?: boolean;
}
