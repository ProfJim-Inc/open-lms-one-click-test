# Skeleton

Placeholder blocks shaped like the content they stand in for, plus `SkeletonGroup` (the accessible loading region) and `SkeletonPresets` (stat card, table rows, chart, card, list rows, page header).

```tsx
import { SkeletonGroup, SkeletonPresets } from '@open-lms/maker-ui/motion';

<SkeletonGroup
  loading={isLoading}
  label="students"
  fallback={<SkeletonPresets.TableRows rows={10} />}
>
  <StudentsTable rows={rows} />
</SkeletonGroup>;
```

## Props

| Skeleton  | Type                           | Default                          |
| --------- | ------------------------------ | -------------------------------- |
| `variant` | `'text' \| 'circle' \| 'rect'` | `'rect'`                         |
| `width`   | number (px) or CSS length      | `100%` (circle 40)               |
| `height`  | number (px) or CSS length      | 16 rect, 12 text, circle = width |
| `lines`   | number (text only)             | 1; the last of several is 60%    |
| `radius`  | number (px) or CSS length      | `corner.default`                 |

| SkeletonGroup | Type      | Default                                                                         |
| ------------- | --------- | ------------------------------------------------------------------------------- |
| `loading`     | boolean   | required                                                                        |
| `label`       | string    | required; announced as "Loading {label}"                                        |
| `fallback`    | ReactNode | required; the skeleton layout                                                   |
| `children`    | ReactNode | the loaded content                                                              |
| `delay`       | ms        | 300, for reloads only; no skeleton at all if a reload ends sooner               |
| `fill`        | boolean   | passes a stretched height (a grid row) to the content, so a card fills its cell |

Presets: `StatCard`, `TableRows({ rows = 5, columns = 4 })`, `Chart({ bars = 7 })`, `Card`, `ListRows({ rows = 4 })`, `PageHeader`.

## Behaviour

- Fill is `surface.muted` with a soft `additive.skeleton.highlight` band (v14 `.sk`).
- One sweep for the whole page: every block paints the same viewport-wide gradient (`background-attachment: fixed`) and joins the shared clock with a negative `animation-delay` of `-(performance.now() % shimmer)`. Blocks mounted at different times stay in phase, so the band reads as one sweep left to right.
- The sheen (`shimmer.ts`): a wide, soft highlight that eases in and out of the fill through two in-between shades, so it has no hard edges. It drifts across on a sine in-out curve for 72% of each 2.8 s cycle, then rests, so it reads as calm rather than busy.
- Only `background-position` animates, one gradient per block.
- Reduced motion (OS or `MotionPreference`): flat fill, no sweep, no fade.
- A group that mounts while loading shows its skeleton at once: a page's first paint is never a blank region. `delay` applies when content already on screen starts loading again.
- When loading ends after the skeleton showed, the content replaces it in the same frame and fades in place (`emphasised`; no rise, which would overflow a scrolling table): no overlap, and no empty frame that would collapse the height and flash the scrollbar. Reloads faster than the delay show the content as is; during the delay the skeleton is mounted but hidden, so the region keeps its height.
- Accessibility: blocks are `aria-hidden`; the region carries `aria-busy` and a visually hidden polite `role="status"` with "Loading {label}". The status sits beside the content, not around it, so the loaded table is not read out as a live region.

## Do and don't

- Do match the real layout (same card frame, row count, bar count) so nothing shifts on load.
- Do keep one `SkeletonGroup` per region that loads on its own.
- Don't add a spinner next to a skeleton.
- Don't drop `delay` to 0 for data that usually arrives fast.
