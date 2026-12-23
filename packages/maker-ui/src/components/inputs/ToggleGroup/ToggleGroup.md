<!-- index: a few choices side by side, one always chosen; `aria-pressed`; wraps when narrow -->

# ToggleGroup

A few choices side by side with one always chosen (Maker `ToggleButtonGroup`), such as a filter above a list.

```tsx
import { ToggleGroup } from '@open-lms/maker-ui';

<ToggleGroup aria-label="Role" options={roles} value={role} onChange={setRole} />;
```

## Props

| Prop         | Type                           | Default  | Notes                                 |
| ------------ | ------------------------------ | -------- | ------------------------------------- |
| `aria-label` | `string`                       | required | what the options choose, such as Role |
| `options`    | `readonly ToggleGroupOption[]` | required | `value` and `label`                   |
| `value`      | `string`                       | required | the chosen option                     |
| `onChange`   | `(value: string) => void`      | required | not called for the option chosen now  |

Other div attributes pass through.

## Behaviour

- `role="group"` of buttons with `aria-pressed`; each is a Tab stop.
- Options wrap to another row when there is no room, and are 44px tall on touch screens.

## Do

- Keep it to about five short options; use a `Select` for more.

## Don't

- Don't switch panels with it; that is `SegmentedTabs`.

## Examples

`toggleGroupExamples`: List filter, Narrow: options wrap.
