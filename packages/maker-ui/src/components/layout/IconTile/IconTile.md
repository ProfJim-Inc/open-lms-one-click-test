<!-- index: Maker's 32px teal-wash square behind a card icon -->

# IconTile

The small rounded square behind a card icon (from Maker's `IconTile`): Maker's light teal wash with the icon in Maker's action teal, an 8px corner, 32px by default.

```tsx
<IconTile>
  <UploadIcon size={20} />
</IconTile>
```

## Props

Extends `HTMLAttributes<HTMLSpanElement>`.

| Prop       | Type        | Default  | Notes                              |
| ---------- | ----------- | -------- | ---------------------------------- |
| `children` | `ReactNode` | required | the icon; it inherits the tile ink |
| `size`     | `number`    | `32`     | width and height in px             |

## Behaviour

- `aria-hidden`: the tile is decoration, so the card's title or label must say what it is.
- Never shrinks in a flex row.
- Values: `additive.card.iconTile.fill` / `.ink`, `corner.default`.

## Don't

- Don't use it for an icon that is the only label of a control; use `IconButton` with a label.

## Examples

`iconTileExamples`: Default 32px and 40px, On a card.
