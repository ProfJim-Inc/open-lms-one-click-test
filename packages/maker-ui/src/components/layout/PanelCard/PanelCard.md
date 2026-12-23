<!-- index: flat panel in a spacing wrapper; fills its grid cell -->

# PanelCard

Maker's panel (from Maker's `PanelCard`): the same flat surface, hairline edge and 20px corner as `Card`, with no shadow, inside a wrapper with 16px padding (24px below). Use it for panels such as the home page's recent activity.

```tsx
<PanelCard innerSx={{ p: 6, gap: 2 }}>
  <Typography variant="cardTitle" component="h2">
    Recent activity
  </Typography>
  <RowList aria-label="Recent activity" items={rows} />
</PanelCard>
```

## Props

Extends `HTMLAttributes<HTMLDivElement>`; attributes and `ref` go to the inner card.

| Prop       | Type             | Default  | Notes                                     |
| ---------- | ---------------- | -------- | ----------------------------------------- |
| `children` | `ReactNode`      | required | the panel's content                       |
| `innerSx`  | `SxProps<Theme>` | none     | merged onto the inner card (padding, gap) |
| `outerSx`  | `SxProps<Theme>` | none     | merged onto the outer spacing wrapper     |

## Behaviour

- Both boxes fill the height of their cell, so panels in one row line up.
- The inner card is a flex column and clips its children to the corner.
- Values: `additive.card.surface`, `.edge`, `.corner`, `space.md` / `space.lg`.

## Don't

- Don't add a shadow: cards are flat on every screen.

## Examples

`panelCardExamples`: Activity panel, Plain panel.
