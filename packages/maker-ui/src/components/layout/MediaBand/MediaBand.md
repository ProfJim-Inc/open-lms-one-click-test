<!-- index: decorative image or looping clip band for the top of a card; drops dead media -->

# MediaBand

The full-bleed band at the top of a card (from Maker's `MediaBand`): an image, or a muted looping clip when the path ends in `.mp4`, `.webm`, `.mov` or `.m4v`. It is decorative: the media is `aria-hidden` with an empty `alt`, so the card's title must carry the meaning.

```tsx
<Card variant="elevated">
  <MediaBand src={course.cover} />
  <CardContent>…</CardContent>
</Card>
```

## Props

Extends `HTMLAttributes<HTMLDivElement>` (without `children`).

| Prop            | Type      | Default                    | Notes                                        |
| --------------- | --------- | -------------------------- | -------------------------------------------- |
| `src`           | `string`  | none                       | image or clip url; none leaves an empty band |
| `poster`        | `string`  | none                       | still a clip shows while it buffers          |
| `aspectRatio`   | `string`  | `'16 / 9'`                 | CSS `aspect-ratio`                           |
| `maxHeight`     | `string`  | none                       | caps the height; the media is cropped        |
| `reducedMotion` | `boolean` | the OS reduced-motion flag | holds a clip still (no autoplay, no loop)    |

## Behaviour

- Shows a 28px spinner while the media loads; media that fails to load is removed, never a broken-file glyph.
- A new `src` gets its own chance after an earlier one failed.
- The extension is read past any `?query` or `#hash`.
- Fill: `additive.card.mediaBand.fill`.

## Differences from Maker

- Maker derives a Cloudflare Stream poster from the clip url; here the poster is the `poster` prop.
- `reducedMotion` defaults to the OS preference instead of `false`.

## Examples

`mediaBandExamples`: Image, 16:9; Capped height; No media.
