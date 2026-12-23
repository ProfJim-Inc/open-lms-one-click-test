<!-- index: CountUp value, toned delta with a spoken sentence, sparkline slot, skeleton -->

# StatCard

Dashboard KPI card (v14 `.stat`): label and icon tile, the value counting up, a toned delta pill and a note. Same frame as `SkeletonPresets.StatCard`, so loading swaps with zero layout shift.

```tsx
import { CheckIcon, StatCard } from '@open-lms/maker-ui';

<StatCard
  label="Active students"
  value={1284}
  icon={<CheckIcon />}
  delta={{ value: 0.06, format: { style: 'percent' }, period: 'on last week' }}
  loading={isLoading}
/>;
```

## Props

| Prop            | Type                                          | Default  | Notes                                                                             |
| --------------- | --------------------------------------------- | -------- | --------------------------------------------------------------------------------- |
| `label`         | `string`                                      | required | also names the loading status                                                     |
| `value`         | `number \| null`                              | required | `null` shows "—", never 0                                                         |
| `unit`          | `string`                                      | none     | small text after the value                                                        |
| `format`        | `Intl.NumberFormatOptions`                    | none     | passed to `CountUp`                                                               |
| `formatValue`   | `(value: number) => string`                   | none     | overrides `format`, e.g. "<$0.01" for a tiny amount                               |
| `locale`        | `string`                                      | runtime  | value and delta                                                                   |
| `delta`         | `StatDelta`                                   | none     | see below                                                                         |
| `note`          | `ReactNode`                                   | none     | after the delta                                                                   |
| `icon`          | `ReactNode`                                   | none     | 32px tile, decorative                                                             |
| `iconTone`      | `'teal' \| 'success' \| 'lilac' \| 'warning'` | `'teal'` | `lilac` is the additive `statTint.lilac`                                          |
| `sparkline`     | `ReactNode`                                   | none     | slot beside the value, about 96 × 32                                              |
| `loading`       | `boolean`                                     | `false`  | `SkeletonGroup` with the stat-card preset                                         |
| `href`          | `string`                                      | none     | whole card is a link (v14 `button.stat`): compact padding, hover edge, focus ring |
| `linkComponent` | `ElementType`                                 | `'a'`    | router link for `href`                                                            |

`StatDelta`: `{ value, goodDirection?: 'up' | 'down' | 'none', period?, format?, words? }`.

## Behaviour

- **Delta:** the sign sets the direction; a value that rounds to zero is flat. Tone follows `goodDirection`: the good way is `positive` (success fill), the other `negative` (warning fill, as v14), flat or `none` is `neutral`.
- **Screen readers:** the signed pill ("+6%") and arrow are hidden; a sentence is read instead ("Up 6% on last week", "No change"). `words` translates Up / Down / No change. `deltaView()` is the pure model.
- **Value:** `CountUp` exposes the final value; the counting digits are hidden.
- **Reduced motion:** CountUp and the skeleton go static.

## Do

- Set `goodDirection="down"` for counts that should fall (flags, overdue invoices).

## Examples

`statCardExamples`: Dashboard row (follows Simulate loading), With a sparkline, Unknown value, Loading.
