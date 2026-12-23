# CountUp

Counts a number from `from` (default 0) to `value` over the `emphasised` duration with easeOutCubic (v14 `countUp`). On a later `value` change it counts from the number on screen.

```tsx
import { CountUp } from '@open-lms/maker-ui/motion';

<CountUp value={1284} locale="en-US" />
<CountUp value={0.734} format={{ style: 'percent' }} />
```

## Props

| Prop          | Type                        | Default                               |
| ------------- | --------------------------- | ------------------------------------- |
| `value`       | number                      | required                              |
| `from`        | number                      | 0                                     |
| `duration`    | ms                          | `emphasised` (520)                    |
| `locale`      | BCP 47 string               | runtime locale                        |
| `format`      | Intl.NumberFormatOptions    | none                                  |
| `formatValue` | `(value: number) => string` | none; overrides `locale` and `format` |

Frames keep the final value's precision (18.5 counts in tenths).

## Accessibility

The moving digits are `aria-hidden` with `aria-live="off"`; a visually hidden copy holds the final formatted value, so screen readers hear the number once. Reduced motion renders the final value at once.

## Do and don't

- Do use it for headline figures when a page's data first arrives.
- Don't use it for values that update live every few seconds.
