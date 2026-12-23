<!-- index: roving focus, arrows -->

# RadioGroup

Maker radio group: custom `role="radio"` buttons in a `role="radiogroup"`, with roving focus per the WAI-ARIA radio pattern. No native radios.

```tsx
import { RadioGroup } from '@open-lms/maker-ui';

<RadioGroup
  label="Digest"
  options={[
    { value: 'day', label: 'Daily' },
    { value: 'week', label: 'Weekly', description: 'Sent on Mondays' },
  ]}
  value={digest}
  onChange={setDigest}
/>;
```

## Props

| Prop            | Type                         | Default      | Notes                                       |
| --------------- | ---------------------------- | ------------ | ------------------------------------------- |
| `label`         | `ReactNode`                  | none         | names the group; or `aria-label`            |
| `options`       | `RadioOption[]`              | required     | `{ value, label, description?, disabled? }` |
| `value`         | `string`                     | none         | controlled                                  |
| `defaultValue`  | `string`                     | none         |                                             |
| `onChange`      | `(value: string) => void`    | none         |                                             |
| `disabled`      | `boolean`                    | `false`      | whole group                                 |
| `orientation`   | `'vertical' \| 'horizontal'` | `'vertical'` | arrows work in both                         |
| `hint`, `error` | `ReactNode`                  | none         | described on the group                      |

## Keyboard

- Tab enters on the selected radio (or the first enabled one) and leaves the group.
- Arrow Down / Right and Up / Left move and select, skipping disabled options and wrapping.
- Space selects the focused radio.

## States

Dot: `input.color.fill` with `border.input` edge; hover `fillHover`; selected `surface.selected` with a `text.onAction` centre; disabled `disabledFill`.

## Do

- Use for 2–5 mutually exclusive options that should all be visible.

## Don't

- Don't use for long lists; use a `Select`.

## Examples

`radioGroupExamples`: Vertical, Horizontal, Disabled option, Disabled group, Error.
