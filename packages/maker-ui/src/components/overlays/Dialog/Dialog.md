<!-- index: sm/md/lg; trap, Escape, scrim, scroll lock, `busy`; full screen or a sheet on phones -->

# Dialog

Maker modal dialog (v14 `dialog` / `.dlg` / `.pm-dialog`): title, optional description, a body that scrolls, and footer actions that stay in view. `phone` says what it becomes on a small screen.

```tsx
import { Button, Dialog, TextField } from '@open-lms/maker-ui';

<Dialog
  open={open}
  onClose={() => setOpen(false)}
  title="Rename school"
  description="Learners and teachers see the new name."
  busy={saving}
  actions={
    <>
      <Button variant="secondary" onClick={() => setOpen(false)}>
        Cancel
      </Button>
      <Button loading={saving} onClick={save}>
        Save
      </Button>
    </>
  }
>
  <TextField label="School name" />
</Dialog>;
```

## Props

| Prop            | Type                                       | Default    | Notes                                                               |
| --------------- | ------------------------------------------ | ---------- | ------------------------------------------------------------------- |
| `open`          | `boolean`                                  | required   |                                                                     |
| `onClose`       | `(reason: 'escape' \| 'scrim' \| 'close')` | required   | never called while `busy`                                           |
| `title`         | `ReactNode`                                | required   | `aria-labelledby`                                                   |
| `description`   | `ReactNode`                                | none       | `aria-describedby`                                                  |
| `actions`       | `ReactNode`                                | none       | footer, right-aligned; shares the row on phones                     |
| `headerActions` | `ReactNode`                                | none       | controls beside the close button, such as a version picker          |
| `maxHeight`     | `number`                                   | none       | caps the height in px (still fits the viewport); the body scrolls   |
| `size`          | `'sm' \| 'md' \| 'lg' \| 'xl'`             | `'md'`     | 400 / 480 / 720 / 1100px (`additive.overlay.dialogWidth`)           |
| `phone`         | `'full' \| 'sheet'`                        | `'full'`   | see Small screens                                                   |
| `dividers`      | `boolean`                                  | `false`    | hairlines between header, scrolling body and footer, for long forms |
| `busy`          | `boolean`                                  | `false`    | blocks Escape, scrim and close button; sets `aria-busy`             |
| `initialFocus`  | `RefObject<HTMLElement>`                   | none       | else the first field, else the dialog itself                        |
| `returnFocus`   | `RefObject<HTMLElement>`                   | none       | else whatever had focus when it opened                              |
| `role`          | `'dialog' \| 'alertdialog'`                | `'dialog'` |                                                                     |
| `closeLabel`    | `string`                                   | `'Close'`  | accessible name of the close button                                 |
| `hideClose`     | `boolean`                                  | `false`    |                                                                     |

## Behaviour

- `aria-modal="true"`, portalled to `body`, page scroll locked (nested locks are counted).
- Tab and Shift+Tab wrap inside; focus that escapes is pulled back. Only the top layer traps, so a Menu or a second dialog on top works.
- Escape and the scrim close it unless `busy`; focus returns to the trigger.
- Fade and 10px rise in, reversed on close (250ms); none under reduced motion.

## Small screens

- `phone="full"`, for something to fill in. Under 560px wide it takes the whole screen, with its actions along the bottom: the first keeps its width, the last fills the rest. On a phone held sideways (under 500px tall) the title and the actions share one row at the top, and the close button goes when there are two actions.
- `phone="sheet"`, for a question. Under 560px wide it rises from the bottom edge with its actions stacked, the last one on top. Wider than that it is a centred card, 440px wide.
- Turning the phone only moves things with CSS: focus, typed text and the open dialog stay.

## Do

- Put the primary action last in `actions`; keep one primary.
- Set `busy` while a save is in flight, together with the button's `loading`.

## Don't

- Don't use for long, side-by-side editing; use a Drawer.
- Don't nest scrolling regions inside the body.

## Examples

`dialogExamples`: Form with busy save, Small, Large.
