<!-- index: clear button, Escape, Enter, debounce, stable caret -->

# SearchField

Maker search box (v14 `.search`): search icon, a clear button only while there is text, Escape clears, Enter searches.

```tsx
import { SearchField } from '@open-lms/maker-ui';

<SearchField aria-label="Search people" value={q} onChange={setQ} debounceMs={250} />
<SearchField aria-label="Search sessions" onSearch={run} />
```

## Props

Extends `InputHTMLAttributes<HTMLInputElement>` (minus `size`, `value`, `defaultValue`, `onChange`, `type`, `prefix`); renders `type="search"` (role `searchbox`). Give it `aria-label` or wrap it with a label.

| Prop           | Type                      | Default          | Notes                                                    |
| -------------- | ------------------------- | ---------------- | -------------------------------------------------------- |
| `value`        | `string`                  | none             | controlled; re-renders never move the caret or selection |
| `defaultValue` | `string`                  | `''`             | uncontrolled                                             |
| `onChange`     | `(value: string) => void` | none             | after `debounceMs` while typing; immediate on clear      |
| `debounceMs`   | `number`                  | `0`              | the input still shows every keystroke                    |
| `onSearch`     | `(value: string) => void` | none             | Enter                                                    |
| `onClear`      | `() => void`              | none             | after the clear button or Escape                         |
| `clearLabel`   | `string`                  | `'Clear search'` | clear button name                                        |
| `size`         | `'sm' \| 'md' \| 'lg'`    | `'sm'`           | 40 / 44 / 48                                             |

## Behaviour

- **Stable caret:** the input renders its own text; a controlled `value` only syncs when it changes, so a lagging or debounced parent never rewrites the DOM value.
- **Clear button:** 24 px, `corner.controlXs`; hover `input.color.optionHover` wash, pressed `shadows.inset`, focus ring; clearing returns focus to the input.
- **Escape:** clears when there is text and stops propagation (a surrounding dialog stays open); when empty it bubbles.
- The browser's own cancel button is hidden.

## Do

- Debounce when `onChange` triggers a request.

## Don't

- Don't reset `value` on every keystroke from the server response; pass the user's text through.

## Examples

`searchFieldExamples`: Empty, With text and clear button, Debounced, Sizes, Disabled.
