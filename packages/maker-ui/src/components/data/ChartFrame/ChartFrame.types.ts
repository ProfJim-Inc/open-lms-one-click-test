import type { ReactNode } from 'react';
import type { ChartLabels } from './chartLabels';

/** One row of chart data: the x value plus a number (or null for unknown) per series. */
export type ChartDatum = Readonly<Record<string, string | number | null>>;

export interface ChartSeries {
  /** Field in each datum. */
  key: string;
  /** Legend, tooltip and table header text. */
  label: string;
  /** Override the Maker palette colour. */
  color?: string;
}

export type ColouredSeries = ChartSeries & { color: string };

/** The data as a table, for assistive tech and the "Show data" view. */
export interface ChartTableData {
  headers: readonly string[];
  rows: readonly (readonly string[])[];
}

export interface ChartFrameProps {
  title: string;
  /** One line under the title. */
  description?: ReactNode;
  /** Series shown as legend swatches; omit for a single unlabelled series. */
  legend?: readonly ColouredSeries[];
  /** The same data as a table: hidden by default, shown with "Show data". */
  table: ChartTableData;
  /** Shows the chart skeleton until false. */
  loading?: boolean;
  /** No data: shows `emptyState` in place of the plot. */
  empty?: boolean;
  emptyState?: ReactNode;
  /** Plot height in px. Defaults to 240. */
  height?: number;
  /** Extra header controls, e.g. a range picker. */
  actions?: ReactNode;
  /** The plot; drawn decoratively, the table carries the data. */
  children?: ReactNode;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<ChartLabels>;
  className?: string;
}

/** Props shared by the Recharts cards. */
export interface ChartCardProps {
  title: string;
  description?: ReactNode;
  data: readonly ChartDatum[];
  /** Field holding the x value. */
  xKey: string;
  /** Table header for the x column. Defaults to the x key. */
  xLabel?: string;
  series: readonly ChartSeries[];
  height?: number;
  loading?: boolean;
  emptyState?: ReactNode;
  actions?: ReactNode;
  /** Value text for axis, tooltip and table. Defaults to en grouping. */
  formatValue?: (value: number) => string;
  /** Value-axis tick text only; defaults to `formatValue`. */
  formatAxisValue?: (value: number) => string;
  /** X text for axis, tooltip and table. */
  formatX?: (value: string | number) => string;
  /** X values to label on the axis (others stay unlabelled); Recharts picks by default. */
  xTicks?: readonly (string | number)[];
  /** Translated strings for the frame; missing keys use the English defaults. */
  labels?: Partial<ChartLabels>;
  className?: string;
}
