<!-- index: icon tile, title, one body line, action slot -->

# EmptyState

Nothing-to-show block (v14 `.empty`) for a table, list, chart or page region.

```tsx
import { Button, EmptyState, SearchIcon } from '@open-lms/maker-ui';

<EmptyState
  icon={<SearchIcon />}
  title="No matches"
  body="Try a different search or clear the filters."
  action={
    <Button variant="secondary" size="sm" onClick={clear}>
      Clear search and filters
    </Button>
  }
/>;
```

## Props

| Prop     | Type        | Default  | Notes                              |
| -------- | ----------- | -------- | ---------------------------------- |
| `title`  | `ReactNode` | required | `cardTitle` role                   |
| `body`   | `ReactNode` | none     | one line, `bodySm`, secondary text |
| `icon`   | `ReactNode` | none     | 40px tile, decorative              |
| `action` | `ReactNode` | none     | one next step                      |

Other div attributes pass through; pass `role="status"` when the block replaces content after a search.

## Behaviour

- Centred stack, 40px block padding, body capped at 420px.
- `Table` uses it for its empty row.

## Don't

- Don't write a paragraph. One line, then the action.

## Examples

`emptyStateExamples`: No results, Nothing yet, Title only.
