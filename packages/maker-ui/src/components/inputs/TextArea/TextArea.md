<!-- index: label, hint, error, counter; multi-line -->

# TextArea

Maker multi-line field (v14 prompt editor `.pm-text`): label, textarea, then error, hint and counter, wired by id. Same surface and states as `TextField`: the surface is a wrapper, and the textarea inside it scrolls clear of the edge.

```tsx
import { TextArea } from '@open-lms/maker-ui';

<TextArea label="Prompt" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
<TextArea label="Notes" maxLength={500} showCounter />
<TextArea label="Emails" resize="none" />
```

## Props

Extends `TextareaHTMLAttributes<HTMLTextAreaElement>`; `ref` goes to the textarea.

| Prop          | Type                   | Default      | Notes                                                      |
| ------------- | ---------------------- | ------------ | ---------------------------------------------------------- |
| `label`       | `ReactNode`            | none         | `<label for>` the textarea                                 |
| `hint`        | `ReactNode`            | none         | in `aria-describedby`                                      |
| `error`       | `ReactNode`            | none         | sets `aria-invalid`, red edge and error icon; listed first |
| `showCounter` | `boolean`              | `false`      | shows `length/maxLength`; needs `maxLength`                |
| `resize`      | `'vertical' \| 'none'` | `'vertical'` | `none` for a field that sizes itself                       |
| `className`   | `string`               | none         | outer wrapper                                              |

## States

`fieldSurface` on the wrapper, with the focus ring while the textarea has focus: rest, hover, focus, error, read-only (inset fill) and disabled. Only the fill and the edge change between them, so nothing moves.

## Size and scrolling

- The textarea fills the wrapper. Its lines keep 12px clear above and below, and that space is part of the textarea's own height (`box-sizing: border-box`). A height, `min-height` or `max-height` set on the textarea is therefore the lines plus 24px: two lines are `calc(2lh + 24px)`. `rows` counts lines only, as in any textarea.
- Long text scrolls inside the wrapper: no line or caret touches the edge. The scrollbar is 6px on a clear track, 4px in from the right edge and short of the rounded corners. Its room is always kept, so lines do not re-wrap when it first shows.
- `resize="vertical"` (default) lets the person drag the field taller or shorter, down to the textarea's `min-height` (120px unless the app sets one). The wrapper is what resizes, so a `max-height` set on the textarea does not stop the drag: give a field that sizes itself (`field-sizing: content`, or a `max-height`) `resize="none"`.
- In forced colours the edge and the focus mark are outlines, and the scrollbar thumb takes the text colour.

## Do

- Set `rows` (or a min-height in the app) for the expected length of text.
- Style the size through the textarea (`'& textarea': { minHeight, maxHeight }`), never the wrapper.

## Don't

- Don't use it for one-line values; use `TextField`.

## Examples

`textAreaExamples`: Label, Hint and counter, Long text scrolls inside, Error, Disabled and read-only.
