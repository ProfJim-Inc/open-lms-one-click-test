# Icons

Maker line icons: 24px-grid strokes drawn in `currentColor`, always decorative (`aria-hidden`). One component per icon, so an app bundles only the icons it imports.

```tsx
import { CloseIcon, SearchIcon } from '@open-lms/maker-ui/icons';

<IconButton aria-label="Close">
  <CloseIcon size={18} />
</IconButton>;
<TextField label="Search staff" prefix={<SearchIcon />} />;
```

| Prop          | Default | Notes                     |
| ------------- | ------- | ------------------------- |
| `size`        | 16      | square size in px         |
| `strokeWidth` | 1.8     | 2.2–2.6 for 12–14px marks |

- **Import by component name.** `MakerIcon name="…"` is only for a glyph that comes from data; the names come from the components (`CloseIcon` → `close`).
- **Name the control, not the icon.** Icons are hidden from assistive tech; the button or link carries the label.
- **Adding an icon:** add `glyphs/<Name>Icon.tsx` with `createIcon('<name>', '<path>')`, export it from `glyphs/index.ts`, and it shows up in the Foundations → Icons gallery. A name used twice fails to compile.
- **App-only icons:** build them with `createIcon` so they match size, stroke and accessibility.
