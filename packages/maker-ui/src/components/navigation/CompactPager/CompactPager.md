<!-- index: first/prev/next/last, "3 / 12", `jumpSlot` -->

# CompactPager

Secondary pager (v14 version history): first, previous, "3 / 12", next and last, with an optional jump picker slot.

```tsx
import { CompactPager } from '@open-lms/maker-ui';

<CompactPager
  page={page}
  pages={pages}
  onPageChange={setPage}
  labels={{ nav: 'Version history pages' }}
  jumpSlot={(jump) => <VersionJump {...jump} />}
/>;
```

## Props

Extends `HTMLAttributes<HTMLElement>` (minus `onChange`).

| Prop           | Type                                          | Default   | Notes                                                                                             |
| -------------- | --------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `page`         | `number`                                      | required  | 1-based; clamped for display                                                                      |
| `pages`        | `number`                                      | required  | at least 1                                                                                        |
| `onPageChange` | `(page) => void`                              | required  |                                                                                                   |
| `ends`         | `'icons' \| 'text'`                           | `'icons'` | `text`: first and last as text buttons at the two ends ("Newest" … "Oldest"), the stepper centred |
| `jumpSlot`     | `(props: CompactPagerJumpProps) => ReactNode` | none      | rendered after the steps; PR 07's searchable jump plugs in                                        |
| `labels`       | `Partial<CompactPagerLabels>`                 | English   | `nav`, `first`, `previous`, `next`, `last`, `position`, `positionLabel`                           |

## Behaviour

- First and Previous disable on page 1; Next and Last on the last page. Focus stays inside the pager when a focused step disables itself.
- The visible "3 / 12" is hidden from assistive tech; a hidden "Page 3 of 12" is announced politely instead.
- 32px ghost icon buttons; 44px hit areas on coarse pointers.

## Don't

- Don't use it for primary table paging; `Pagination` shows the range and rows per page.

## Examples

`compactPagerExamples`: Middle page, First page, Last page, Single page, With jump slot.
