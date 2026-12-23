<!-- index: page stack, 4→2 stat row, wide/narrow split -->

# PageGrid

The three responsive page grids v14 uses.

```tsx
<PageGrid kind="stats" as="ul" aria-label="This month">
  {statCards}
</PageGrid>
```

## Props

Takes the attributes of the element chosen with `as`.

| Prop   | Type                            | Default   | Notes                                                  |
| ------ | ------------------------------- | --------- | ------------------------------------------------------ |
| `kind` | `'stack' \| 'stats' \| 'split'` | `'stack'` | see below                                              |
| `as`   | `div`, `ul`, `ol`, `section`    | `'div'`   | `ul` for a list of stat cards; `ref` is typed to match |

| Kind    | v14      | Layout                                           |
| ------- | -------- | ------------------------------------------------ |
| `stack` | `.wrap`  | one column, 32px gaps (24 below 760px)           |
| `stats` | `.stats` | four columns, 16px gaps; two below 1080px        |
| `split` | `.split` | 1.55fr / 1fr, 16px gaps; one column below 1180px |

## Examples

`pageGridExamples`: Stat row, Split, Page stack.
