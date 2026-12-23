# Splash

The boot loader: a brand mark draws itself (plate, then each shape) inside three slow dashed rings with orbiting dots. Use it while a whole page waits on the server, such as a hard refresh while the session is checked. For a region that knows its shape, use a `SkeletonGroup` instead.

Pass your brand as `mark`: SVG paths in draw order, plate first, and their `viewBox`. Without it the splash draws a neutral plate and disc.

```tsx
import { Splash } from '@open-lms/maker-ui';
import type { SplashMarkArt } from '@open-lms/maker-ui';

const brandMark: SplashMarkArt = {
  viewBox: '0 0 64 64',
  paths: [
    { key: 'plate', fill: theme.maker.surface.card, d: 'M0 0H64V64H0Z' },
    { key: 'shape', fill: theme.palette.primary.main, d: 'M16 16H48V48H16Z' },
  ],
};

<Suspense
  fallback={<Splash label="Loading the admin" mark={brandMark} ground="/brand/ground.webp" />}
>
  <SignedInFrame>{children}</SignedInFrame>
</Suspense>;
```

## Props

| Prop          | Type          | Default            |
| ------------- | ------------- | ------------------ |
| `label`       | string        | —                  |
| `showDelayMs` | number        | 200                |
| `ground`      | string        | —                  |
| `mark`        | SplashMarkArt | neutral plate+disc |

- Fixed and full screen, on the Maker page colour (and ground, when given).
- Fades in only after `showDelayMs`, so a fast load never flashes it.
- `role="status"` with `label`; the art is `aria-hidden`.
- Reduced motion: still rings and a fully drawn mark.
