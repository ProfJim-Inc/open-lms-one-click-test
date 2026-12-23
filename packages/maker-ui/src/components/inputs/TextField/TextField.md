<!-- index: label, hint, error, counter, affixes -->

# TextField

Maker text field: label, field, then error, hint and counter, wired by id.

```tsx
import { TextField } from '@open-lms/maker-ui';

<TextField label="Work email" hint="We send the code here." error={emailError} />
<TextField label="Display name" maxLength={40} showCounter />
<TextField label="Website" prefix="https://" suffix=".edu" />
```

## Props

Extends `InputHTMLAttributes<HTMLInputElement>` (minus `size` and `prefix`); `ref` goes to the input.

| Prop          | Type                   | Default | Notes                                                                         |
| ------------- | ---------------------- | ------- | ----------------------------------------------------------------------------- |
| `label`       | `ReactNode`            | none    | `<label for>` the input                                                       |
| `hint`        | `ReactNode`            | none    | in `aria-describedby`                                                         |
| `error`       | `ReactNode`            | none    | sets `aria-invalid`, red edge and error icon; listed first in the description |
| `showCounter` | `boolean`              | `false` | shows `length/maxLength`; needs `maxLength`; works controlled or not          |
| `prefix`      | `ReactNode`            | none    | text or icon inside the field, before the value                               |
| `suffix`      | `ReactNode`            | none    | after the value                                                               |
| `size`        | `'sm' \| 'md' \| 'lg'` | `'md'`  | 40 / 44 (`controlHeight.input`) / 48                                          |
| `className`   | `string`               | none    | outer wrapper                                                                 |

## States

`fieldSurface` (shared with SearchField, ChipInput and CodeInput):

- **Rest:** `input.color.fillFocus` (white), 1 px `border.input` edge, no shadow.
- **Hover:** a darker edge, `additive.fieldHover.edge`.
- **Focus:** `input.color.fillFocus`, `border.focused` edge, `ring.focused`.
- **Error:** `border.danger` edge; `ring.dangerFocused` when focused.
- **Read-only:** `surface.inset` fill and a quiet `border.default` edge, no hover or focus fill change, default cursor; focus keeps the `ring.focused` ring for keyboard users. **Disabled:** `disabledFill` / `disabledText`, no edge.

## Do

- Always give a visible label; use the hint for format rules.
- Write errors that say how to fix it ("Enter a full email address.").

## Don't

- Don't use placeholder text as the label.
- Don't show the counter on fields without a real limit.

## Examples

`textFieldExamples`: Label, Hint, Error, Counter, Prefix and suffix, Sizes, Disabled and read-only.
