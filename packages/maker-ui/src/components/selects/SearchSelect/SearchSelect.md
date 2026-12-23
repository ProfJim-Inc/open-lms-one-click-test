<!-- index: local filter; search field on top, result count -->

# SearchSelect

Maker select for longer lists (v14 searchable select, `.pm-picker`): the popover has a search field on top, the filtered list, then a result count.

```tsx
import { SearchSelect } from '@open-lms/maker-ui';

<SearchSelect
  label="School"
  options={schools}
  searchLabel="Search schools"
  onChange={(v) => setSchool(v)}
/>;
```

## Props

`SelectBaseProps` (see Select), plus:

| Prop           | Type                      | Default        | Notes                                            |
| -------------- | ------------------------- | -------------- | ------------------------------------------------ |
| `options`      | `readonly SelectOption[]` | required       | filtered locally by label, description and value |
| `value`        | `string \| null`          | none           | controlled                                       |
| `defaultValue` | `string \| null`          | `null`         | uncontrolled                                     |
| `onChange`     | `(value, option) => void` | none           |                                                  |
| `searchLabel`  | `string`                  | `'Search'`     | search field name and placeholder                |
| `emptyText`    | `string`                  | `'No matches'` |                                                  |
| `countText`    | `(count) => string`       | "12 results"   | footer, announced politely                       |

## Behaviour

- **In a Dialog:** the open paper is a layer on top of the dialog, so its search field keeps focus and Escape closes the paper, not the dialog.
- **Trigger:** a button named "label value", with `aria-haspopup="listbox"`. ArrowDown/ArrowUp or a click opens it.
- **Panel:** the search field takes focus and is the combobox (`aria-autocomplete="list"`, `aria-controls`, `aria-activedescendant`). Arrows, Home, End and Enter work from the field; Escape closes and returns focus to the trigger.
- Typing re-filters and highlights the selection, or the first enabled match.
- Focus leaving the panel closes it. Reopening clears the query.
- Keys pressed during IME composition are ignored, so ending a composition with Enter never chooses.
- The panel is at least 340px wide, capped at the viewport less 24px.

## Don't

- Don't use it for server-side lists; use `RemoteSearchSelect`.

## Examples

`searchSelectExamples`: Placeholder, Chosen with hint, Error, Read-only and disabled.
