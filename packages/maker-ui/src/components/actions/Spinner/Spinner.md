<!-- index: `currentColor`; `role="status"` with a label; static on reduced motion -->

# Spinner

Maker loading ring. Draws in `currentColor`, so it takes the colour of the text around it.

```tsx
import { Spinner } from '@open-lms/maker-ui';

<Spinner label="Loading people" />
<span><Spinner /> Checking code…</span>
```

## Props

| Prop        | Type                           | Default | Notes                                                               |
| ----------- | ------------------------------ | ------- | ------------------------------------------------------------------- |
| `size`      | `'xs' \| 'sm' \| 'md' \| 'lg'` | `'xs'`  | `iconSize` tokens: 16 / 18 / 20 / 24 px                             |
| `label`     | `string`                       | none    | standalone: renders `role="status"` with this text, visually hidden |
| `className` | `string`                       | none    |                                                                     |

## States

- **Spinning:** 800 ms linear turn.
- **Reduced motion:** static ring (`useReducedMotion()` plus a `prefers-reduced-motion` media query).

## Do

- Give a standalone spinner a `label`.
- Leave `label` off inside a control that already says what is happening (`Button loading`, "Checking code…").

## Don't

- Don't set a colour on it; set the colour of its container.
- Don't show more than one spinner for the same wait.
