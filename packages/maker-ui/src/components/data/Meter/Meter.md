<!-- index: a thin bar for a share, beside the words that say it -->

# Meter

A 6px bar for a share of something: courses done, a part used. It is a picture only and is hidden from assistive tech, so the number always stands beside it in words. As wide as its container.

```tsx
import { Meter } from '@open-lms/maker-ui';

<Meter value={done / total} />
<span>5 of 6</span>
```

## Props

`Meter` extends `HTMLAttributes<HTMLSpanElement>`.

| Prop    | Type     | Default | Notes                                       |
| ------- | -------- | ------- | ------------------------------------------- |
| `value` | `number` |         | The filled part, from 0 to 1. It is clamped |

For something that is running now, such as an upload, use an element with `role="progressbar"` instead.
