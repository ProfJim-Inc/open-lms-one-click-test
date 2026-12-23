import { useTheme } from '@mui/material/styles';
import type { JSX } from 'react';
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartFrame } from '../ChartFrame/ChartFrame';
import { chartAxes } from '../shared/chartAxes';
import { ChartTooltip } from '../shared/ChartTooltip';
import { PlotBox } from '../shared/PlotBox';
import { chartFrameProps, useChartCard } from '../shared/useChartCard';
import type { ChartCardState } from '../shared/useChartCard';
import { LINE_STYLE } from './LineChartCard.styles';
import type { LineChartCardProps } from './LineChartCard.types';

function LinePlot({ props, chart }: { props: LineChartCardProps; chart: ChartCardState }) {
  const axes = chartAxes(useTheme(), {
    ...chart,
    xKey: props.xKey,
    wholeNumbers: props.wholeNumbers,
  });
  const tooltip = <ChartTooltip formatValue={chart.formatValue} formatX={chart.formatX} />;
  return (
    <LineChart
      width={chart.width}
      height={chart.height}
      data={[...props.data]}
      margin={axes.margin}
    >
      <CartesianGrid {...axes.grid} />
      <XAxis {...axes.x} />
      <YAxis {...axes.y} />
      <Tooltip
        cursor={{ ...LINE_STYLE.cursor, stroke: axes.cursor.stroke }}
        isAnimationActive={false}
        content={tooltip}
      />
      {chart.series.map((s) => (
        <Line
          key={s.key}
          type={props.curve ?? 'monotone'}
          dataKey={s.key}
          name={s.label}
          stroke={s.color}
          strokeWidth={LINE_STYLE.strokeWidth}
          dot={false}
          activeDot={LINE_STYLE.activeDot}
          isAnimationActive={chart.animate}
        />
      ))}
    </LineChart>
  );
}

/** Line chart card on Recharts: Maker palette, grid and tooltip; static under reduced motion. */
export function LineChartCard(props: LineChartCardProps): JSX.Element {
  const chart = useChartCard(props);
  return (
    <ChartFrame {...chartFrameProps(props, chart)}>
      <PlotBox ref={chart.plotRef}>
        {chart.width > 0 ? <LinePlot props={props} chart={chart} /> : null}
      </PlotBox>
    </ChartFrame>
  );
}
