<!-- index: Enter/comma, validate, duplicate guard -->

# ChipInput

Maker chip field (v14 `.domains` / `.dchip`): type and press Enter or comma to add a chip; each chip has a labelled remove button.

```tsx
import { ChipInput } from '@open-lms/maker-ui';

<ChipInput
  label="Email domains"
  value={domains}
  onChange={setDomains}
  normalize={(s) => s.trim().toLowerCase()}
  validate={(s) => (DOMAIN.test(s) ? null : `"${s}" is not a domain.`)}
/>;
```

## Props

| Prop                                  | Type                        | Default                 | Notes                                                    |
| ------------------------------------- | --------------------------- | ----------------------- | -------------------------------------------------------- |
| `label`                               | `ReactNode`                 | required                | names the input and the chip list                        |
| `value`                               | `readonly string[]`         | none                    | controlled                                               |
| `defaultValue`                        | `readonly string[]`         | `[]`                    |                                                          |
| `onChange`                            | `(chips: string[]) => void` | none                    | after add or remove                                      |
| `validate`                            | `(entry) => string \| null` | none                    | message shown inline; the text stays to fix              |
| `normalize`                           | `(entry) => string`         | trim                    | runs before checks                                       |
| `duplicateMessage`                    | `(entry) => string`         | `"x" is already added.` | duplicate guard                                          |
| `removeLabel`                         | `(chip) => string`          | `Remove x`              | remove button name                                       |
| `hint`, `error`                       | `ReactNode`                 | none                    | the inline entry error wins over `error`                 |
| `placeholder`, `disabled`, `readOnly` |                             |                         | disabled and read-only show chips without remove buttons |

## Behaviour

- Enter or comma adds; a pasted list splits on commas and new lines and adds in order, stopping at the first invalid or duplicate entry (it stays in the input with its message).
- Backspace in an empty input removes the last chip. Removing returns focus to the input.
- Typing clears the inline error.
- Chips and the input share one row (input `flex: 1 1 120px`, min 120 px) and wrap only when the row is full; empty, the box is 44 px like TextField md.

## States

Frame uses the Maker field surface (focus-within ring, error edge, disabled). Chips: `surface.selectedSubtle`, `border.selected` edge, `input.color.optionSelectedText`; remove hover `surface.tertiaryPressed`.

## Do

- Normalise before validating (case, spaces).

## Don't

- Don't use for free text with commas in it.

## Examples

`chipInputExamples`: Empty, With chips and validation, Error, Disabled.
