# RouteProgress

Maker's route loader: a 4px teal bar across the top of the window while a page change waits on the server. It shows only after `showDelayMs` (150ms), so quick changes never flash it. It trickles like GitHub's bar: a fast start that slows smoothly toward 92% (one 12s ease-out transition from `@starting-style`, transform only, so it never loops or stalls), then runs to 100% and fades when the page arrives. Use it once, in the app shell; the page itself shows its skeleton.

```tsx
import { RouteProgress } from '@open-lms/maker-ui';

<RouteProgress pending={navigating} label="Loading page" />;
```

| Prop          | Type    | Default |
| ------------- | ------- | ------- |
| `pending`     | boolean | —       |
| `label`       | string  | —       |
| `showDelayMs` | number  | 150     |

`useDelayedPresence(active, showMs, exitMs)` is the timing on its own (`hidden` → `shown` → `leaving`), for any indicator of a wait.
