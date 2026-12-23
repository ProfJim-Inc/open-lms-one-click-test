import type { Theme } from '@mui/material/styles';

export interface ChartAxisOptions {
  xKey: string;
  /** Value-axis tick text. */
  formatAxisValue: (value: number) => string;
  formatX: (value: string | number) => string;
  /** X values to label; Recharts picks when absent. */
  xTicks?: readonly (string | number)[];
  /** No value-axis ticks between whole numbers. */
  wholeNumbers?: boolean;
}

/** Recharts grid, axis and cursor props in Maker tokens (v14 `.chart`): hairline grid, caption ticks. */
export function chartAxes(theme: Theme, options: ChartAxisOptions) {
  const { border, text, input } = theme.maker;
  const { fontSize, fontWeight } = theme.typography.caption;
  const tick = {
    fill: text.secondary,
    fontSize,
    fontWeight,
    fontFamily: theme.typography.fontFamily,
  };
  return {
    grid: { stroke: border.default, vertical: false },
    x: {
      dataKey: options.xKey,
      tick,
      tickLine: false,
      axisLine: { stroke: border.default },
      tickMargin: 8,
      tickFormatter: options.formatX,
      ...(options.xTicks ? { ticks: [...options.xTicks] } : {}),
    },
    y: {
      tick,
      tickLine: false,
      axisLine: false,
      width: 48,
      allowDecimals: !options.wholeNumbers,
      tickFormatter: options.formatAxisValue,
    },
    cursor: { fill: input.color.optionHover, stroke: border.bold },
    margin: { top: 8, right: 8, bottom: 0, left: 0 },
  };
}
