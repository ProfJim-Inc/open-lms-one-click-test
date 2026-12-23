<!-- index: indeterminate -->

# Checkbox

Maker checkbox with an indeterminate state. The native input stays (keyboard, forms, `aria-checked="mixed"`) but is invisible over the drawn Maker box, so no browser look shows.

```tsx
import { Checkbox } from '@open-lms/maker-ui';

<Checkbox label="Send me a copy" checked={copy} onChange={setCopy} />
<Checkbox label="All schools" checked={all} indeterminate={some} onChange={toggleAll} />
```

## Props

Extends `InputHTMLAttributes<HTMLInputElement>` (minus `type`, `onChange`, `size`); `ref` goes to the input.

| Prop            | Type                         | Default | Notes                             |
| --------------- | ---------------------------- | ------- | --------------------------------- |
| `onChange`      | `(checked: boolean) => void` | none    |                                   |
| `indeterminate` | `boolean`                    | `false` | dash icon, `aria-checked="mixed"` |
| `label`         | `ReactNode`                  | none    | or pass `aria-label`              |
| `description`   | `ReactNode`                  | none    | `aria-describedby`                |
| `row`           | `boolean`                    | `false` | fills its list row, see below     |

## States

- **Unchecked:** `input.color.fill`, `border.input` edge, `corner.checkbox`; hover `fillHover`.
- **Checked / indeterminate:** `surface.selected` with a `text.onAction` check or dash.
- **Focus-visible:** Maker ring at `corner.checkboxFocus`.
- **Disabled:** `disabledFill` / `disabledText`; checked disabled `surface.muted`.
- **Row:** the label fills its row (flex or block parent) with `space.xs` / `space.sm` padding, so a click anywhere on the row ticks it. Hover `surface.tertiaryHover`; ticked `surface.selectedSubtle`, with the hover wash over it. A disabled row takes neither.

## Do

- Use indeterminate for a "select all" over a partly selected list.
- Use `row` for each checkbox of a list of things to pick, such as people or courses.

## Don't

- Don't use for an instant on/off setting; use `Switch`.

## Examples

`checkboxExamples`: Unchecked, Checked, Indeterminate, With description, Disabled, Rows of a list.
