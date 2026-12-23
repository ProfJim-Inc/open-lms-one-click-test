<!-- index: drop zone + Upload; accept and size checks -->

# FileDrop

Maker upload tile (v14 `.drop`): a dashed drop zone with an Upload button. Type and size are checked inline; the native file input is always hidden.

```tsx
import { FileDrop } from '@open-lms/maker-ui';

<FileDrop
  label="School logo"
  accept=".png,.svg"
  maxBytes={2 * 1024 * 1024}
  hint="PNG or SVG, up to 2 MB."
  onChange={setLogo}
  preview={(file) => <img src={URL.createObjectURL(file)} alt="" />}
/>;
```

## Props

| Prop            | Type                           | Default              | Notes                                                         |
| --------------- | ------------------------------ | -------------------- | ------------------------------------------------------------- |
| `label`         | `ReactNode`                    | required             | names the `role="group"`                                      |
| `value`         | `File \| null`                 | none                 | controlled                                                    |
| `defaultValue`  | `File \| null`                 | `null`               | uncontrolled                                                  |
| `onChange`      | `(file: File \| null) => void` | none                 | accepted files only; null after Remove                        |
| `accept`        | `string`                       | none                 | native syntax: `.png`, `image/*`, `application/pdf`           |
| `maxBytes`      | `number`                       | none                 |                                                               |
| `messages`      | `{ type?, size? }`             | built-in             | override the error texts                                      |
| `preview`       | `(file: File) => ReactNode`    | none                 | thumbnail slot in the selected-file row; file icon without it |
| `dropText`      | `ReactNode`                    | `'Drag a file here'` |                                                               |
| `buttonLabel`   | `string`                       | `'Upload'`           |                                                               |
| `hint`, `error` | `ReactNode`                    | none                 | a rejected file's message wins over `error`                   |
| `disabled`      | `boolean`                      | `false`              | ignores drops; button disabled                                |

Helpers: `matchesAccept(file, accept)`, `formatBytes(bytes)`.

## Keyboard and ARIA

- The Upload button (a Maker secondary `Button`) is the keyboard path; Enter or Space opens the picker. The error and hint describe it.
- The zone is a mouse and drag target only (no nested interactive role).
- The selected file shows as a row: thumbnail slot (or file icon), name, size (`formatBytes`, caption) and a "Remove {name}" tertiary button.

## States

Rest: 1.5 px dashed `border.bold`, teal ink. Hover / dragover: `input.color.dragoverFill`, `border.selected`. Error: `border.danger`. Disabled: `disabledFill` / `disabledText`.

## Do

- Put the accepted types and size limit in the hint.

## Don't

- Don't rely on `accept` alone; the component checks it on drop too.

## Examples

`fileDropExamples`: Empty, Selected with preview, Error, Disabled.
