<!-- index: titled rows: tinted tile, caption, meter, badge, value; links or buttons -->

# RowList

The v14 `.rows` list used in cards: each row has a title, and optionally a tinted icon tile, a caption, a meter bar, a badge and a right-aligned value. A row with `href` is a link and one with `onClick` is a button; both show a chevron and a hover wash. Rows are split by a hairline that hides around the hovered row.

```tsx
import { Lozenge, RowList } from '@open-lms/maker-ui';

<RowList
  aria-label="Least active schools"
  linkComponent={NextLink}
  items={[
    {
      key: 'riverside',
      title: 'Riverside Primary',
      meter: 0.21,
      badge: <Lozenge tone="warning">Low</Lozenge>,
      value: '21%',
      href: '/people?tab=schools',
    },
  ]}
/>;
```

## Props

Extends `HTMLAttributes<HTMLUListElement>`.

| Prop            | Type                     | Default  | Notes                              |
| --------------- | ------------------------ | -------- | ---------------------------------- |
| `items`         | `readonly RowListItem[]` | required | see below                          |
| `linkComponent` | `ElementType`            | `'a'`    | a router Link for rows with `href` |

`RowListItem`: `key`, `title`, plus optional `caption`, `icon`, `iconTone` (a `LozengeTone`, default `neutral`), `meter` (0–1, clamped), `badge`, `value`, `href`, `onClick`.

## Behaviour

- A `ul` of `li`; name it with `aria-label` or `aria-labelledby`.
- A link or button row is named by its title and caption; the tile, meter and chevron are decorative.
- Where a badge or value no longer fits beside the title (a narrow card, large text) it drops under it; the tile and chevron stay in place.
- Loading and empty states belong to the card around it: `SkeletonGroup` with `SkeletonPresets.ListRows`, and `EmptyState`.

## Examples

`rowListExamples`: Linked rows with tinted tiles, Meters with values and a badge, Activity with times.
