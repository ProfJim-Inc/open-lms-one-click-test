<!-- index: hover delay, focus, Escape, `aria-describedby`, hoverable bubble -->

# Tooltip

Maker tooltip (v14 `.maker-tooltip`): a short teal-700 bubble that adds to a control's name. Never the only way to get the information.

```tsx
import { IconButton, Tooltip } from '@open-lms/maker-ui';

<Tooltip title="Upload a roster CSV">
  <IconButton aria-label="Upload roster">…</IconButton>
</Tooltip>;
```

## Props

| Prop        | Type                | Default    | Notes                                         |
| ----------- | ------------------- | ---------- | --------------------------------------------- |
| `title`     | `ReactNode`         | required   | short text                                    |
| `children`  | `ReactElement`      | required   | one focusable element; its handlers still run |
| `placement` | `'bottom' \| 'top'` | `'bottom'` | flips when there is no room                   |
| `delay`     | `number`            | 400        | hover delay (`motion.delay.tooltip`)          |
| `disabled`  | `boolean`           | `false`    | renders only the child                        |

## Behaviour

- Hover shows it after the delay; keyboard focus shows it at once; blur hides it.
- Leaving the trigger hides it after 100ms, and the pointer can move onto the bubble without it closing (WCAG 1.4.13).
- Escape hides it, in the capture phase, so a Dialog underneath stays open.
- While shown, the child's `aria-describedby` lists the bubble's id (`role="tooltip"`), after any ids it already had.
- 150ms fade in; none under reduced motion.

## Do

- Use on icon buttons and truncated text.

## Don't

- Don't put links, buttons or essential instructions in a tooltip.
- Don't wrap disabled elements; they can't take focus.

## Examples

`tooltipExamples`: Icon buttons, On a button, no delay.
