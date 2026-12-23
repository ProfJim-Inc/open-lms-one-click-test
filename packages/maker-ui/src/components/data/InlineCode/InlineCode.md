<!-- index: an identifier such as a prompt key, in monospace secondary text -->

# InlineCode

An identifier (a prompt key, an id) in a monospace stack, secondary text colour, wrapping anywhere so a long key never widens its container.

```tsx
import { InlineCode } from '@open-lms/maker-ui';

<span>Welcome back</span>
<InlineCode>welcomeBackMessage</InlineCode>
```

## Props

`InlineCode` extends `HTMLAttributes<HTMLElement>` (it renders `<code>`).

| Prop   | Type           | Default | Notes                                                         |
| ------ | -------------- | ------- | ------------------------------------------------------------- |
| `size` | `'sm' \| 'md'` | `'sm'`  | `sm`: caption, under a name; `md`: body small, beside a title |

`MONO_FONT` is exported for the rare place that styles its own code text.
