<!-- index: alertdialog; danger tone starts on Cancel; loading confirm -->

# ConfirmDialog

A Dialog for one decision: Cancel and a confirm verb. The danger tone is for archive and delete.

```tsx
import { ConfirmDialog } from '@open-lms/maker-ui';

<ConfirmDialog
  open={open}
  tone="danger"
  title="Archive Riverside Middle?"
  message="Learners lose access until you restore it. Reports stay."
  confirmLabel="Archive school"
  loading={archiving}
  onConfirm={archive}
  onClose={() => setOpen(false)}
/>;
```

## Props

| Prop           | Type                    | Default     | Notes                                          |
| -------------- | ----------------------- | ----------- | ---------------------------------------------- |
| `open`         | `boolean`               | required    |                                                |
| `onClose`      | `() => void`            | required    | Cancel, Escape, scrim; not while `loading`     |
| `onConfirm`    | `() => void`            | required    | not called again while `loading`               |
| `title`        | `ReactNode`             | required    | a question                                     |
| `message`      | `ReactNode`             | none        | the consequence; `aria-describedby`            |
| `confirmLabel` | `string`                | required    | a verb, never "OK" or "Yes"                    |
| `cancelLabel`  | `string`                | `'Cancel'`  |                                                |
| `tone`         | `'default' \| 'danger'` | `'default'` | danger: danger Button, focus starts on Cancel  |
| `loading`      | `boolean`               | `false`     | spinner on confirm; Cancel disabled; no close  |
| `size`         | `DialogSize`            | `'md'`      |                                                |
| `phone`        | `DialogPhone`           | `'sheet'`   | `'full'` by itself when there are `children`   |
| `children`     | `ReactNode`             | none        | extra content, such as a "type the name" field |

## Behaviour

- `role="alertdialog"` with no close button; it closes through Cancel, Escape or the scrim.
- On a phone it is a sheet from the bottom edge; with `children` (a field to fill in) it takes the whole screen. When the children only tell, such as why it was refused, pass `phone="sheet"`.
- Initial focus: Cancel for danger (the least destructive choice), the confirm button otherwise.

## Do

- Say what happens in `message`, and whether it can be undone.

## Don't

- Don't confirm actions that are easy to undo; show a Toast with Undo instead.

## Examples

`confirmDialogExamples`: Danger: archive, Default: publish.
