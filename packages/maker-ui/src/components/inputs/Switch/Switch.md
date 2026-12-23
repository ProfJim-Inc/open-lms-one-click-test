<!-- index: `role="switch"` -->

# Switch

Maker on/off switch (v14 `.switch`): a `role="switch"` button with `aria-checked`. Space and Enter toggle it; clicking the label toggles it too.

```tsx
import { Switch } from '@open-lms/maker-ui';

<Switch label="Weekly digest" checked={on} onChange={setOn} />;
```

## Props

Extends `ButtonHTMLAttributes<HTMLButtonElement>` (minus `onChange`, `value`, `role`).

| Prop             | Type                         | Default | Notes                                  |
| ---------------- | ---------------------------- | ------- | -------------------------------------- |
| `checked`        | `boolean`                    | none    | controlled                             |
| `defaultChecked` | `boolean`                    | `false` |                                        |
| `onChange`       | `(checked: boolean) => void` | none    |                                        |
| `label`          | `ReactNode`                  | none    | names the switch; or pass `aria-label` |
| `description`    | `ReactNode`                  | none    | `aria-describedby`                     |
| `disabled`       | `boolean`                    | `false` |                                        |

## States

- **Off:** `input.color.toggleOff`, `border.bold` edge; hover `toggleOffHover`.
- **On:** `toggleOn`; hover `toggleOnHover`; thumb slides `toggleWidth − controlHeight.xs`.
- **Disabled:** off `input.color.disabledFill`, on `toggleOnDisabled`.
- **Focus-visible:** Maker ring. Reduced motion: no slide transition. 44 px hit area on touch.

## Do

- Use for settings that apply immediately.

## Don't

- Don't use inside a form that needs Save; use `Checkbox`.

## Examples

`switchExamples`: Off, On, With description, Disabled.
