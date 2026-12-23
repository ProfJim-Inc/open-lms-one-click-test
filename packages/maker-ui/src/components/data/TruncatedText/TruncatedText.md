<!-- index: one-line ellipsis; `useTextOverflow` shows a tooltip only when the text is cut -->

# TruncatedText

One line of text cut with an ellipsis (v14 folder names), plus `useTextOverflow`, which reports whether the text is actually cut so a Maker `Tooltip` shows the full name only then.

```tsx
import { Tooltip, TruncatedText, useTextOverflow } from '@open-lms/maker-ui';

function FolderButton({ name }: { name: string }) {
  const { ref, overflowing } = useTextOverflow(name);
  return (
    <Tooltip title={name} disabled={!overflowing}>
      <button type="button">
        <FolderIcon />
        <TruncatedText ref={ref}>{name}</TruncatedText>
      </button>
    </Tooltip>
  );
}
```

## Props

`TruncatedText` extends `HTMLAttributes<HTMLSpanElement>` and takes a `ref`.

`useTextOverflow(text)` returns `{ ref, overflowing }`: put `ref` on the element that truncates.

## Behaviour

- **Measure:** `overflowing` is `scrollWidth > clientWidth`, measured on mount, on every resize (`ResizeObserver`) and when `text` changes.
- **Layout:** `display: block`, `min-width: 0` and `flex: 1 1 auto`, so it shrinks inside a flex row.
- **Names:** the text stays in the DOM, so the control's accessible name is the full text; the tooltip is a visual aid only.

## Do

- Wrap the focusable control, not the span, in the `Tooltip`.

## Don't

- Don't show a tooltip that repeats text that is fully visible.

## Examples

`truncatedTextExamples`: Fits: no tooltip; Cut: tooltip on hover and focus.
