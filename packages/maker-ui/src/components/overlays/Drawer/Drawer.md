<!-- index: right/left, width token; modal or non-modal -->

# Drawer

Maker side panel (v14 `.drawer`), for the prompt editor and other side-by-side work. Modal by default; non-modal keeps the page usable.

```tsx
import { Button, Drawer } from '@open-lms/maker-ui';

<Drawer
  open={open}
  onClose={() => setOpen(false)}
  title="Edit prompt"
  description="Changes apply from the next session."
  actions={<Button onClick={save}>Save draft</Button>}
>
  …
</Drawer>;
```

## Props

| Prop           | Type                     | Default   | Notes                                                                    |
| -------------- | ------------------------ | --------- | ------------------------------------------------------------------------ |
| `open`         | `boolean`                | required  |                                                                          |
| `onClose`      | `(reason) => void`       | required  | `'escape' \| 'scrim' \| 'close'`; never while `busy`                     |
| `title`        | `ReactNode`              | required  | `aria-labelledby`                                                        |
| `eyebrow`      | `ReactNode`              | none      | small uppercase line above the title                                     |
| `description`  | `ReactNode`              | none      | `aria-describedby`                                                       |
| `actions`      | `ReactNode`              | none      | footer; stays in view while the body scrolls                             |
| `side`         | `'right' \| 'left'`      | `'right'` |                                                                          |
| `width`        | `'sm' \| 'md' \| 'lg'`   | `'md'`    | 400 / 560 / 720px (`additive.overlay.drawerWidth`), capped at the screen |
| `modal`        | `boolean`                | `true`    | false: no scrim, trap or scroll lock                                     |
| `busy`         | `boolean`                | `false`   |                                                                          |
| `initialFocus` | `RefObject<HTMLElement>` | none      | else the first field, else the panel                                     |
| `returnFocus`  | `RefObject<HTMLElement>` | none      |                                                                          |
| `closeLabel`   | `string`                 | `'Close'` |                                                                          |

## Behaviour

- Modal: same as Dialog (aria-modal, trap, Escape, scrim, scroll lock, focus return).
- Non-modal: `role="dialog"` without `aria-modal`; focus moves in on open, Tab can leave, Escape closes only while focus is inside, and focus returns to the trigger only if it was inside.
- Slides in from its edge (250ms); none under reduced motion.

## Do

- Use for editing that needs the page context, or for long forms.

## Don't

- Don't stack two drawers; open a Dialog from a drawer instead.

## Examples

`drawerExamples`: Prompt editor (modal, right), Non-modal, Left, wide.
