<!-- index: N boxes; type, paste, arrows, Backspace; error and locked -->

# CodeInput

One-time code entry (v14 `.au-otp`): N single-character boxes in a labelled group.

```tsx
import { CodeInput } from '@open-lms/maker-ui';

<CodeInput label="Sign-in code" onComplete={verify} error={codeError} locked={checking} />;
```

## Props

| Prop           | Type                           | Default        | Notes                                          |
| -------------- | ------------------------------ | -------------- | ---------------------------------------------- |
| `label`        | `ReactNode`                    | required       | names the `role="group"` via `aria-labelledby` |
| `length`       | `number`                       | `6`            |                                                |
| `value`        | `string`                       | none           | controlled                                     |
| `defaultValue` | `string`                       | `''`           |                                                |
| `onChange`     | `(code: string) => void`       | none           | every change                                   |
| `onComplete`   | `(code: string) => void`       | none           | once every box is filled                       |
| `pattern`      | `RegExp`                       | `/^[0-9]$/`    | per character                                  |
| `inputMode`    | `'numeric' \| 'text'`          | `'numeric'`    |                                                |
| `error`        | `ReactNode`                    | none           | every box `aria-invalid` and described by it   |
| `hint`         | `ReactNode`                    | none           |                                                |
| `locked`       | `boolean`                      | `false`        | disables every box (checking, too many tries)  |
| `boxLabel`     | `(position, length) => string` | `Digit N of L` | per-box name                                   |
| `autoFocus`    | `boolean`                      | none           | first box                                      |

## Keyboard

- Typing an allowed character fills the box and moves to the next; typing over a filled box replaces it.
- Paste (or autofill) fills from the focused box, dropping disallowed characters; autofill that replaces a filled box keeps the whole code.
- Backspace clears the box, or the previous one when empty, and moves back.
- ArrowLeft / ArrowRight / Home / End move between boxes.
- The first box has `autocomplete="one-time-code"` so mobile keyboards offer the SMS or email code.

## States

Boxes use the Maker field surface (rest / hover / focus / error) at `controlHeight.lg` with `corner.controlMd`; locked uses the disabled field fill.

## Do

- Lock while verifying and show progress in the hint ("Checking code…").

## Don't

- Don't auto-submit on a partial code; use `onComplete`.

## Examples

`codeInputExamples`: Empty, Partly filled, Error, Locked, Four boxes.
