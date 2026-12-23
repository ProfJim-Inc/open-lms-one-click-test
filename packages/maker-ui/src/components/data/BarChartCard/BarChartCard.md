<!-- index: Recharts bars; highlighted x, grouped or stacked; static under reduced motion -->

# BarChartCard

Bar chart on Recharts inside `ChartFrame` (v14 `.hchart`): Maker palette, 6px top corners, bars up to 48px wide, the Maker tooltip.

```tsx
import { BarChartCard } from '@open-lms/maker-ui';

<BarChartCard
  title="Sessions this week"
  data={days}
  xKey="day"
  xLabel="Day"
  series={[{ key: 'sessions', label: 'Sessions' }]}
  highlightX="Today"
/>;
```

## Props

`ChartCardProps` (see LineChartCard), plus:

| Prop         | Type               | Default | Notes                                                    |
| ------------ | ------------------ | ------- | -------------------------------------------------------- |
| `highlightX` | `string \| number` | none    | that bar in teal 300 (v14 `.bar.today`); one series only |
| `stacked`    | `boolean`          | `false` | stacks series; only the top segment is rounded           |

`xTicks` (from `ChartCardProps`) labels only the x values given, e.g. every 7th day back from today, so long ranges never crowd; `formatAxisValue` sets value-axis tick text apart from the tooltip and table.

## Behaviour

- Several series are grouped side by side unless `stacked`.
- Reduced motion turns the grow-in animation off.
- Data, empty, loading and the table view come from `ChartFrame`.

## Examples

`barChartCardExamples`: Single series with today highlighted (follows Simulate loading), Thirty days labelled weekly, Grouped series, Stacked, Empty.
