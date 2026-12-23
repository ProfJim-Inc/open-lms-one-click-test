<!-- index: status pill (also the badge); additive lozenge tones, dot or icon -->

# Lozenge

Status pill (v14 `.loz`) for table cells, cards and headers. Also serves as the badge: there is one pill shape in Maker.

```tsx
import { Lozenge } from '@open-lms/maker-ui';

<Lozenge tone="success" dot>
  Active
</Lozenge>;
```

## Props

| Prop       | Type                                                       | Default     | Notes                                  |
| ---------- | ---------------------------------------------------------- | ----------- | -------------------------------------- |
| `tone`     | `'neutral' \| 'info' \| 'success' \| 'warning' \| 'error'` | `'neutral'` | additive `lozenge` tokens              |
| `dot`      | `boolean`                                                  | `false`     | 6px leading dot in the text colour     |
| `icon`     | `ReactNode`                                                | none        | leading decorative icon; wins over dot |
| `children` | `ReactNode`                                                | required    | the status word                        |

Other span attributes pass through.

## Behaviour

- 24px high, 6px corner, `micro` caps (600 11px, 1.1px tracking), one line with ellipsis.
- Colours come from `theme.maker.lozenge[tone]`: fill, text and a 1px inset edge.
- The dot and icon are `aria-hidden`; the word carries the meaning, so colour is never the only signal.

## Do

- Keep the word to one or two: "Active", "Paused", "Needs review".

## Don't

- Don't make it clickable; use a `Button` or a chip.

## Examples

`lozengeExamples`: Tones, With a dot, With an icon.
