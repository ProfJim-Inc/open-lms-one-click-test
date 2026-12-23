<!-- index: avatar, name and role for the account slot; compact on phone -->

# ShellAccount

The signed-in person for the `AppShell` account slot: round initials avatar (v14 `.me`), name and role. Display only; the account menu comes in a later PR.

```tsx
<ShellAccount name="Sam Adeyemi" role="Admin" />
```

## Props

Extends `HTMLAttributes<HTMLSpanElement>` (a `span`, so it can sit inside a menu trigger button).

| Prop      | Type        | Default       | Notes                                              |
| --------- | ----------- | ------------- | -------------------------------------------------- |
| `name`    | `string`    | required      | initials come from its first and last words        |
| `role`    | `string`    | —             | caption under the name                             |
| `avatar`  | `ReactNode` | initials      | such as an `img`; decorative                       |
| `compact` | `boolean`   | phone: `true` | avatar only; name and role stay for screen readers |

## Behaviour

- Inside the phone bar the avatar turns paper-on-teal and the text goes visually hidden.
- Long names and roles truncate with an ellipsis.

## Examples

`shellAccountExamples`: Name and role, Name only, Compact.
