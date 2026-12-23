<!-- index: primary, secondary, tertiary, danger; sm/md/lg; loading never narrower -->

# Button

Maker action button. Four weights, three sizes, and a pending state that keeps the label and never gets narrower.

```tsx
import { Button } from '@open-lms/maker-ui';

<Button onClick={save} loading={saving}>Save changes</Button>
<Button variant="secondary">Cancel</Button>
<Button variant="danger" startIcon={<TrashIcon />}>Remove</Button>
```

## Props

Extends `ButtonHTMLAttributes<HTMLButtonElement>`; `ref` is forwarded.

| Prop        | Type                                                 | Default     | Notes                                                                                                    |
| ----------- | ---------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------- |
| `variant`   | `'primary' \| 'secondary' \| 'tertiary' \| 'danger'` | `'primary'` |                                                                                                          |
| `size`      | `'sm' \| 'md' \| 'lg'`                               | `'md'`      | `controlHeight` 32 / 40 / 48; corners `controlSm/Md/Lg`; 44 px hit area on touch                         |
| `loading`   | `boolean`                                            | `false`     | spinner replaces `startIcon`; label kept; never narrower; `aria-busy`; clicks ignored; stays focusable   |
| `busyLabel` | `ReactNode`                                          | none        | replaces the label while `loading`; the button grows if it and the spinner need more than the idle width |
| `startIcon` | `ReactNode`                                          | none        | decorative                                                                                               |
| `endIcon`   | `ReactNode`                                          | none        | hidden while loading                                                                                     |
| `fullWidth` | `boolean`                                            | `false`     |                                                                                                          |
| `edge`      | `'start' \| 'end'`                                   | none        | pulls the padding outside on that side, so the label lines up with the text beside it                    |
| `type`      | `'button' \| 'submit' \| 'reset'`                    | `'button'`  |                                                                                                          |

## States

Paints mirror the Maker design's button styles: primary, destructive, secondary, ghost and disabled. Code: `Button.paint.ts`.

| State         | Primary                                                          | Secondary                                                              | Tertiary                          | Danger                                                                      |
| ------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------- |
| rest          | `surface.action` + `gradients.actionPrimary`, edge teal 800      | `surface.actionSecondary` + `gradients.actionSecondary`, `border.bold` | transparent, teal 600             | `status.error.solid` + `gradients.actionDanger`, edge `actionBorder.danger` |
| hover (lift)  | brightens to teal 500 + `actionPrimaryHover` gradient and shadow | `actionSecondaryHover` gradient and shadow                             | `surface.tertiaryHover`, teal 800 | `actionDangerHover` gradient and shadow                                     |
| pressed       | `surface.actionPressed` + `actionPrimaryPressed` inset           | `actionSecondaryPressed` gradient and inset                            | `surface.tertiaryPressed`         | `actionDangerPressed` + `shadows.actionPrimaryPressed`                      |
| loading       | keeps the rest paint; spinner in the label colour                | same                                                                   | same                              | same                                                                        |
| focus-visible | 2 px `border.focused` outline, 2 px offset                       | same                                                                   | same                              | same                                                                        |
| disabled      | `surface.disabled` / `text.disabled`, no edge or shadow          | same                                                                   | transparent fill, `text.disabled` | same as primary                                                             |

`aria-disabled` paints a button as disabled but keeps it focusable; the caller ignores the click. While `loading` the rest paint wins.

## Do

- Use one primary per view; pair it with a secondary.
- Set `loading` while the request runs, instead of disabling the button.
- Use `danger` only for destructive actions, ideally behind a confirm.

## Don't

- Don't put a spinner in `children`; use `loading`.
- Don't use tertiary for the main action of a form.

## Examples

`buttonExamples`: Primary, Secondary, Tertiary, Danger, Sizes, With icons, Loading, Busy label, Busy label in a parent sized by its content, Busy label full width, Disabled, Full width.
