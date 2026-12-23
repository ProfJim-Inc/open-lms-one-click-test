<!-- index: Recharts line; Maker palette and tooltip; static under reduced motion -->

# LineChartCard

Line chart on Recharts inside `ChartFrame`: Maker palette, hairline grid, caption ticks and the Maker tooltip.

```tsx
import { LineChartCard } from '@open-lms/maker-ui';

<LineChartCard
  title="Minutes by week"
  data={weeks}
  xKey="week"
  xLabel="Week"
  series={[
    { key: 'practice', label: 'Practice' },
    { key: 'roleplay', label: 'Role-play' },
  ]}
  formatValue={(n) => n.toLocaleString(locale)}
  loading={isLoading}
/>;
```

## Props

`ChartCardProps`: `title`, `description`, `data` (`ChartDatum[]`), `xKey`, `xLabel`, `series` (`{ key, label, color? }[]`), `height` (240), `loading`, `emptyState`, `actions`, `formatValue`, `formatAxisValue` (value-axis ticks; defaults to `formatValue`), `formatX`, `xTicks` (x values to label; Recharts picks by default), `labels` (passed to `ChartFrame`), plus:

| Prop           | Type                                                 | Default      |
| -------------- | ---------------------------------------------------- | ------------ |
| `curve`        | `'monotone' \| 'linear' \| 'step'`                   | `'monotone'` |
| `wholeNumbers` | `boolean`: no value-axis ticks between whole numbers | `false`      |

## Behaviour

- 2px lines, no resting dots, a 4px dot on hover; a `null` value leaves a gap.
- The surface is sized from its box with a ResizeObserver, so it follows the card width without overflowing it.
- Reduced motion (OS or `MotionPreference`) turns the draw-in animation off; the tooltip never animates.
- Empty when every value is `null` or there are no rows.
- Data, empty, loading and the table view come from `ChartFrame`.

## Examples

`lineChartCardExamples`: Two series with a gap (follows Simulate loading), Single series, Loading.
