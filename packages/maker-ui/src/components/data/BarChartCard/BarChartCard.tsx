import { useTheme } from '@mui/material/styles';
import type { JSX } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartFrame } from '../ChartFrame/ChartFrame';
import type { ColouredSeries } from '../ChartFrame/ChartFrame.types';
import { chartAxes } from '../shared/chartAxes';
import { ChartTooltip } from '../shared/ChartTooltip';
import { PlotBox } from '../shared/PlotBox';
import { chartFrameProps, useChartCard } from '../shared/useChartCard';
import type { ChartCardState } from '../shared/useChartCard';
import { BAR_STYLE } from './BarChartCard.styles';
import type { BarChartCardProps } from './BarChartCard.types';

interface PlotProps {
  props: BarChartCardProps;
  chart: ChartCardState;
}

// The highlighted x draws in teal 300 (v14 `.bar.today`); only with one series.
function highlightCells({ props, chart }: PlotProps, s: ColouredSeries, light: string) {
  if (props.highlightX === undefined || chart.series.length > 1) {
    return null;
  }
  return props.data.map((row, i) => (
    <Cell key={i} fill={row[props.xKey] === props.highlightX ? light : s.color} />
  ));
}

// Stacked bars round only the top segment.
const barRadius = (stacked: boolean | undefined, top: boolean): [number, number, number, number] =>
  stacked && !top ? [0, 0, 0, 0] : BAR_STYLE.radius;

function BarPlot({ props, chart }: PlotProps): JSX.Element {
  const theme = useTheme();
  const axes = chartAxes(theme, { ...chart, xKey: props.xKey });
  const tooltip = <ChartTooltip formatValue={chart.formatValue} formatX={chart.formatX} />;
  return (
    <BarChart
      width={chart.width}
      height={chart.height}
      data={[...props.data]}
      margin={axes.margin}
      barGap={BAR_STYLE.barGap}
      barCategoryGap={BAR_STYLE.barCategoryGap}
    >
      <CartesianGrid {...axes.grid} />
      <XAxis {...axes.x} />
      <YAxis {...axes.y} />
      <Tooltip cursor={{ fill: axes.cursor.fill }} isAnimationActive={false} content={tooltip} />
      {chart.series.map((s, i) => (
        <Bar
          key={s.key}
          dataKey={s.key}
          name={s.label}
          fill={s.color}
          stackId={props.stacked ? 'stack' : undefined}
          radius={barRadius(props.stacked, i === chart.series.length - 1)}
          maxBarSize={BAR_STYLE.maxBarSize}
          isAnimationActive={chart.animate}
        >
          {highlightCells({ props, chart }, s, theme.maker.scale.teal['300'])}
        </Bar>
      ))}
    </BarChart>
  );
}

/** Bar chart card on Recharts: Maker palette, grid and tooltip; static under reduced motion. */
export function BarChartCard(props: BarChartCardProps): JSX.Element {
  const chart = useChartCard(props);
  return (
    <ChartFrame {...chartFrameProps(props, chart)}>
      <PlotBox ref={chart.plotRef}>
        {chart.width > 0 ? <BarPlot props={props} chart={chart} /> : null}
      </PlotBox>
    </ChartFrame>
  );
}
