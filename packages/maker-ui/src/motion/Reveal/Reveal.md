# Reveal

Fade plus a small rise (`motionRise`, 10px) when content mounts, over the `emphasised` duration and curve (v14 `rise-in`). `RevealGroup` wraps each child in a `Reveal`, one stagger step (50ms) apart, capped at `maxSteps` (default 4, as v14) so long lists do not lag.

```tsx
import { RevealGroup } from '@open-lms/maker-ui/motion';

<RevealGroup>
  {stats.map((s) => (
    <StatCard key={s.id} {...s} />
  ))}
</RevealGroup>;
```

## Props

| Reveal  | Type   | Default |
| ------- | ------ | ------- |
| `index` | number | 0       |

| RevealGroup | Type   | Default |
| ----------- | ------ | ------- |
| `maxSteps`  | number | 4       |

`RevealGroup` renders `display: contents`, so children stay items of the parent grid or flex row.

## Do and don't

- Do reveal once, when data arrives; not on every re-render.
- Don't reveal interactive controls the user is already looking for (menus, dialogs have their own motion).
- Reduced motion: no animation, no delay.
