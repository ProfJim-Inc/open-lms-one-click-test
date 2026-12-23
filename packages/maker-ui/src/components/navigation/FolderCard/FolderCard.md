<!-- index: compact folder tile with an independent actions slot; responsive FolderGrid list -->

# FolderCard

Maker folder tile (v14 subfolder grid): one button opens the folder (folder glyph, name, chevron) and an independent `actions` slot holds its `Menu`. `FolderGrid` lays the cards out in responsive columns.

```tsx
import { FolderCard, FolderGrid, Menu } from '@open-lms/maker-ui';

<FolderGrid aria-label="Subfolders">
  {folders.map((folder) => (
    <FolderCard
      key={folder.id}
      name={folder.name}
      onOpen={() => open(folder.id)}
      actions={<Menu label={`Actions for folder ${folder.name}`} items={items(folder)} />}
    />
  ))}
</FolderGrid>;
```

## Props

| Prop      | Type         | Default      | Notes                                       |
| --------- | ------------ | ------------ | ------------------------------------------- |
| `name`    | `string`     | required     | one line; the open button's accessible name |
| `onOpen`  | `() => void` | required     | the whole open button                       |
| `actions` | `ReactNode`  | none         | usually a `Menu`; never inside the button   |
| `icon`    | `ReactNode`  | `FolderIcon` | replaces the glyph                          |

`FolderGrid` takes `HTMLAttributes<HTMLUListElement>`; give it an `aria-label`.

## Behaviour

- **Grid:** `auto-fill` columns of at least 220px (about 3 at 1365px, 4 at 1440px, 5 on large screens), two columns from 520px to 780px, one below.
- **Card:** card surface, hairline border, 10px corner, 4px inset. The open button is 36px tall (44px at 780px and below), with the tertiary hover and pressed washes and the focus ring.
- **Name:** cut with an ellipsis (`TruncatedText`); the Maker tooltip shows the full name only while it is cut.
- **Actions:** a sibling of the open button, so opening the menu never opens the folder.

## Don't

- Don't put counts or extra text in the card; the folder name is the whole label.

## Examples

`folderCardExamples`: Subfolder grid with menus; Long name: tooltip only when cut.
