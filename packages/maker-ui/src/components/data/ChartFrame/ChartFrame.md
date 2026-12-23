<!-- index: chart card: title, legend, empty, loading, "Show data" table view -->

# ChartFrame

Chart card (v14 `.card`) around any plot: title, description, legend, header actions, empty and loading states, and the same data as a real table. `LineChartCard` and `BarChartCard` render inside it; use it directly for a custom drawing.

```tsx
import { ChartFrame, chartTable } from '@open-lms/maker-ui';

<ChartFrame
  title="Sessions this week"
  table={chartTable({ data, xKey: 'day', xLabel: 'Day', series })}
  loading={isLoading}
  empty={data.length === 0}
>
  <MyPlot data={data} />
</ChartFrame>;
```

## Props

| Prop          | Type                   | Default                  | Notes                                        |
| ------------- | ---------------------- | ------------------------ | -------------------------------------------- |
| `title`       | `string`               | required                 | names the region and the data table          |
| `description` | `ReactNode`            | none                     | one caption line                             |
| `legend`      | `ColouredSeries[]`     | none                     | drawn only for two or more series            |
| `table`       | `{ headers, rows }`    | required                 | strings; `chartTable()` builds it            |
| `loading`     | `boolean`              | `false`                  | `SkeletonGroup` with `SkeletonPresets.Chart` |
| `empty`       | `boolean`              | `false`                  | shows `emptyState` instead of the plot       |
| `emptyState`  | `ReactNode`            | "No data for this range" |                                              |
| `height`      | `number`               | `240`                    | plot height                                  |
| `actions`     | `ReactNode`            | none                     | e.g. a range picker                          |
| `children`    | `ReactNode`            | none                     | the plot                                     |
| `labels`      | `Partial<ChartLabels>` | English                  | `showData`, `showChart`                      |

## Behaviour

- **Accessibility:** the card is a region named by the title. The plot is `aria-hidden`; the data table (caption = title, row headers on the x column) is always in the accessibility tree.
- **Show data:** a tertiary button (`aria-expanded`, `aria-controls`) swaps the plot for the visible table and back. Hidden when empty. Its text comes from `labels` ("Show data" / "Show chart"); missing keys keep `defaultChartLabels`.
- **Model:** `chartPalette(theme)` (teal 600, gold 600, lilac, success 500, teal 300, stone 500; each at least 3:1 on the card), `colourSeries`, `isChartEmpty` (zero counts as data, null does not), `chartTable` (unknowns read "—").

## Examples

`chartFrameExamples`: Custom plot with data-table view, Empty, Loading.
