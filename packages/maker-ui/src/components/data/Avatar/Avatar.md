<!-- index: a person's initials in a circle; decoration beside their name -->

# Avatar

A person's initials in a 36px circle (v14 `.me`), for table rows, lists and the topbar.

```tsx
import { Avatar } from '@open-lms/maker-ui';

<Avatar name="Sam Adeyemi" />;
```

## Props

| Prop      | Type        | Default  | Notes                                                    |
| --------- | ----------- | -------- | -------------------------------------------------------- |
| `name`    | `string`    | required | initials of the first and last words; an email gives one |
| `picture` | `ReactNode` | none     | drawn instead of the initials, such as an `img`          |

Other span attributes pass through.

## Behaviour

- `aria-hidden`: it repeats the name, so the name itself must be beside it.

## Don't

- Don't use it alone to say who someone is.

## Examples

`avatarExamples`: Beside a name, Without a name.
