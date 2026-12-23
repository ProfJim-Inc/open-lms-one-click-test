import { useTheme } from '@mui/material/styles';
import { useMemo } from 'react';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { chartPalette, chartTable, colourSeries, isChartEmpty } from '../ChartFrame/chartModel';
import type {
  ChartCardProps,
  ChartFrameProps,
  ChartTableData,
  ColouredSeries,
} from '../ChartFrame/ChartFrame.types';
import { useElementWidth } from './useElementWidth';

const grouping = new Intl.NumberFormat();
const defaultFormatValue = (value: number): string => grouping.format(value);

export interface ChartCardState {
  plotRef: (el: HTMLElement | null) => void;
  width: number;
  height: number;
  series: ColouredSeries[];
  table: ChartTableData;
  empty: boolean;
  animate: boolean;
  formatValue: (value: number) => string;
  formatAxisValue: (value: number) => string;
  formatX: (value: string | number) => string;
  xTicks?: readonly (string | number)[];
}

/** Everything a Recharts card needs: Maker colours, the table view, size and motion. */
export function useChartCard(props: ChartCardProps): ChartCardState {
  const theme = useTheme();
  const { ref: plotRef, width } = useElementWidth();
  const reduced = useMotionReduced();
  const { data, xKey, xLabel, formatValue = defaultFormatValue, formatX = String } = props;
  const series = useMemo(
    () => colourSeries(props.series, chartPalette(theme)),
    [props.series, theme],
  );
  const table = useMemo(
    () => chartTable({ data, xKey, xLabel: xLabel ?? xKey, series, formatValue, formatX }),
    [data, xKey, xLabel, series, formatValue, formatX],
  );
  return {
    plotRef,
    width,
    height: props.height ?? 240,
    series,
    table,
    empty: isChartEmpty(data, series),
    animate: !reduced,
    formatValue,
    formatAxisValue: props.formatAxisValue ?? formatValue,
    formatX,
    xTicks: props.xTicks,
  };
}

/** ChartFrame props from a card's props and state, shared by every Recharts card. */
export function chartFrameProps(props: ChartCardProps, chart: ChartCardState): ChartFrameProps {
  return {
    title: props.title,
    description: props.description,
    legend: chart.series,
    table: chart.table,
    loading: props.loading,
    empty: chart.empty,
    emptyState: props.emptyState,
    height: chart.height,
    actions: props.actions,
    labels: props.labels,
    className: props.className,
  };
}
