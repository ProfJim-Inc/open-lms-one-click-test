import type { Theme } from '@mui/material/styles';
import type { ChartDatum, ChartSeries, ChartTableData, ColouredSeries } from './ChartFrame.types';

/** Series colours from Maker tokens, in the order series take them. */
export function chartPalette(theme: Theme): string[] {
  const { teal, gold, success, stone } = theme.maker.scale;
  return [
    teal['600'],
    gold['600'],
    theme.maker.additive.statTint.lilac.fg,
    success['500'],
    teal['300'],
    stone['500'],
  ];
}

/** Gives each series its own colour or the next palette colour. */
export function colourSeries(
  series: readonly ChartSeries[],
  palette: readonly string[],
): ColouredSeries[] {
  return series.map((s, i) => ({ ...s, color: s.color ?? palette[i % palette.length]! }));
}

/** No rows, or every series value unknown. Zero counts as data. */
export function isChartEmpty(data: readonly ChartDatum[], series: readonly ChartSeries[]): boolean {
  return !data.some((row) => series.some((s) => typeof row[s.key] === 'number'));
}

export interface ChartTableInput {
  data: readonly ChartDatum[];
  xKey: string;
  xLabel: string;
  series: readonly ChartSeries[];
  formatValue?: (value: number) => string;
  formatX?: (value: string | number) => string;
}

const plain = (value: number): string => String(value);

/** The chart's data as table rows; unknown values read "—". */
export function chartTable(input: ChartTableInput): ChartTableData {
  const { data, xKey, series, formatValue = plain, formatX = String } = input;
  return {
    headers: [input.xLabel, ...series.map((s) => s.label)],
    rows: data.map((row) => {
      const x = row[xKey];
      const values = series.map((s) => {
        const v = row[s.key];
        return typeof v === 'number' ? formatValue(v) : '—';
      });
      return [x === null || x === undefined ? '—' : formatX(x), ...values];
    }),
  };
}
