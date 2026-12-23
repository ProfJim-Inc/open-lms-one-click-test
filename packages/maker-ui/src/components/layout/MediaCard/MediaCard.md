<!-- index: picture, title, type and state, a note and a progress bar on a Maker card; link or button -->

# MediaCard

The course card of the admin design, built from Maker's `Card`, `CardMedia` and `CardActionArea`. Home, Courses, Library and Projects draw the same card.

```tsx
<MediaCard
  image={course.cover}
  title="Handling price objections"
  label="Video"
  meta="Published"
  note="412 learners · 64% done"
  progress={0.64}
  href={`/admin/courses/${course.id}`}
  linkComponent={Link}
/>
```

## Props

Extends MUI `CardProps` (without `title`, `onClick` and `children`), so `variant` takes `outlined` (default), `inset`, `raised` or `elevated`; all four draw the same flat card.

| Prop            | Type              | Default  | Notes                                     |
| --------------- | ----------------- | -------- | ----------------------------------------- |
| `image`         | `string`          | required | 16:10, cropped to fill; decorative        |
| `title`         | `ReactNode`       | required | names the link or button                  |
| `label`         | `ReactNode`       | none     | small capitals, such as the type          |
| `meta`          | `ReactNode`       | none     | across from `label`, such as the state    |
| `note`          | `ReactNode`       | none     | a line under them, such as the figures    |
| `progress`      | `number` or null  | none     | 4px bar, clamped; null keeps its room     |
| `href`          | `string`          | none     | the whole card is a link                  |
| `onClick`       | `(event) => void` | none     | the whole card is a button when no `href` |
| `linkComponent` | `ElementType`     | `'a'`    | router link for `href`                    |

## Behaviour

- The card is three grid rows: picture, title, foot. Give the grid cell that holds it `MEDIA_CARD_CELL` (or put the card straight in the grid) and every card in a row has its title and its foot on the same rows, so the hairlines stand at one height whatever the titles wrap to. The bar sits at the very foot, under the words.
- The bar is hidden from assistive tech, so say the figure in `meta` or `note`.
- With `progress={null}` the card draws no bar but keeps its room, so it lines up with neighbours that draw one. Use it where there is nothing to show yet, rather than an empty track.
- Hover darkens the edge and dims the picture; keyboard focus draws Maker's ring round the card; a press darkens the fill. These come from the theme, so any `Card` holding a `CardActionArea` has them.
- With no `href` and no `onClick` the card is static and takes no focus.
- It has no width of its own and fills its grid cell; long names wrap and are never cut. In a row of uneven cards the link still covers the whole card.

## Don't

- Don't put a button or menu inside a linked card; place it beside the action area in a plain `Card`.

## Examples

`mediaCardExamples`: Course cards, Long names, Card variants.
