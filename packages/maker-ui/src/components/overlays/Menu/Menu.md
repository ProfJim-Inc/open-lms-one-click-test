<!-- index: menu button; roving focus, typeahead, danger and disabled items -->

# Menu

Maker menu button (v14 `.menu`) for row actions. The default trigger is a ghost "more" IconButton.

```tsx
import { Menu } from '@open-lms/maker-ui';

<Menu
  label="Actions for Riverside Middle"
  header={{ title: 'Riverside Middle', caption: '864 learners' }}
  items={[
    { id: 'rename', label: 'Rename', onSelect: rename },
    { id: 'resend', label: 'Resend invite', disabled: true },
    { kind: 'divider', id: 'd1' },
    { id: 'archive', label: 'Archive school', danger: true, onSelect: confirmArchive },
  ]}
/>;
```

## Props

| Prop            | Type                                | Default        | Notes                                                                                                     |
| --------------- | ----------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------- |
| `label`         | `string`                            | required       | name of the default trigger                                                                               |
| `items`         | `readonly MenuEntry[]`              | required       | items (`id`, `label`, `icon?`, `danger?`, `disabled?`, `hint?`, `onSelect?`) or `{ kind: 'divider', id }` |
| `renderTrigger` | `(props: MenuTriggerProps) => Node` | "more" button  | spread the props onto a Button or IconButton                                                              |
| `header`        | `{ title, caption? }`               | none           | v14 `.mh`, outside the `role="menu"` list                                                                 |
| `placement`     | `'bottom-end' \| 'bottom-start'`    | `'bottom-end'` | flips when there is no room; `'right-end'` opens beside a side rail                                       |
| `onOpenChange`  | `(open: boolean) => void`           | none           |                                                                                                           |
| `disabled`      | `boolean`                           | `false`        | disables the trigger, e.g. while a change from this menu is saving                                        |

## Behaviour

- Trigger: `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` while open. Click, Enter, Space or ArrowDown open on the first item; ArrowUp on the last.
- Menu: `role="menu"` labelled by the trigger; items are `role="menuitem"`, dividers `role="separator"`.
- ArrowDown/ArrowUp wrap, Home/End jump; disabled items and dividers are skipped.
- `{ kind: 'label', id, label }` is plain text in the list (`role="presentation"`), such as the signed-in person's name: skipped by arrows, Home/End and typeahead, and never selected.
- Typeahead: typed letters jump to the next matching item; repeating a letter cycles; the query clears after 500ms.
- Select (click, Enter or Space) runs `onSelect`, closes and returns focus to the trigger first, so a dialog opened from `onSelect` returns there too.
- Escape closes with focus back on the trigger; an outside click closes without moving focus; Tab closes and moves on.
- Registers as the top layer while open, so Escape inside a Dialog closes only the menu.

## Do

- Name the trigger with the row, such as "Actions for Riverside Middle".
- Put danger items last, after a divider.

## Don't

- Don't hide the only path to an action in a menu when there is room for a button.

## Examples

`menuExamples`: Row actions with header, Custom trigger.
