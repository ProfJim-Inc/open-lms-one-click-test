<!-- index: short lists; select-only combobox, typeahead, never native -->

# Select

Maker select for short lists (v14 `.msel` + `.lb`): a field-styled trigger over a custom listbox popover. Never a native `<select>` or browser popup.

```tsx
import { Select } from '@open-lms/maker-ui';

<Select label="Role" options={roles} value={role} onChange={(value) => setRole(value)} />;
```

## Props

Shared by every Maker select (`SelectBaseProps`): `id`, `label`, `aria-label`, `hint`, `error`, `placeholder` ("Choose"), `disabled`, `readOnly`, `size`, `name`, `className`, `onOpenChange`.

| Prop           | Type                           | Default  | Notes                                         |
| -------------- | ------------------------------ | -------- | --------------------------------------------- |
| `options`      | `readonly SelectOption[]`      | required | `value`, `label`, `description?`, `disabled?` |
| `value`        | `string \| null`               | none     | controlled                                    |
| `defaultValue` | `string \| null`               | `null`   | uncontrolled                                  |
| `onChange`     | `(value, option) => void`      | none     | only when the value changes                   |
| `size`         | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'md'`   | 32 / 40 / 44 / 48; `xs` is the pager size     |
| `name`         | `string`                       | none     | adds a hidden input for plain form posts      |
| `active`       | `boolean`                      | `false`  | teal look for a set list filter (v14 `.on`)   |

## Behaviour

- **ARIA:** a select-only combobox (`role="combobox"` on the trigger button, `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`). Focus stays on the trigger; the listbox is named by the label.
- **Keys, closed:** ArrowDown, ArrowUp, Enter and Space open on the selection; Home and End open at the ends; a letter opens on the first match.
- **Keys, open:** arrows move and stop at the ends, skipping disabled options; Home and End jump; letters gather into a typeahead query that resets after 500ms; Enter or Space choose; Escape closes without choosing (and doesn't close a surrounding dialog); Tab closes.
- Keys pressed during IME composition are ignored.
- An outside press closes it. Choosing returns focus to the trigger.
- **States:** error (`aria-invalid`, danger edge), hint, read-only (focusable, `aria-readonly`, never opens), disabled.
- The popover is at least 200px and never narrower than the trigger; it flips above when there is no room below.
- When neither side has 200px of room, as on a phone held sideways, it lies over the trigger and may take the height of the viewport, so no row is cut off.

## Do

- Use it for up to about 12 options. Past that, use `SearchSelect`.
- Plug it into `Pagination`'s `pageSizeSlot` with `size="xs"` (see the examples).

## Don't

- Don't use it for actions; that's a Menu.

## Examples

`selectExamples`: Placeholder, Chosen with hint, Error, Sizes, Read-only and disabled, In Pagination as rows per page.
