<!-- index: injected `loadPage`; debounce, abort, skeleton, empty, error + retry, paged footer -->

# RemoteSearchSelect

Maker select over server data: search on top, one page of results, then a pager footer. The fetch is injected; the component has no network code.

```tsx
import { RemoteSearchSelect } from '@open-lms/maker-ui';

<RemoteSearchSelect
  label="Learner"
  searchLabel="Search learners"
  loadPage={({ query, page, pageSize, signal }) =>
    api.learners({ query, page, pageSize }, { signal })
  }
  value={learnerId}
  valueLabel={learnerName}
  onChange={(value, option) => setLearner(option)}
/>;
```

## Props

`SelectBaseProps` (see Select), plus:

| Prop           | Type                                                         | Default                  | Notes                                       |
| -------------- | ------------------------------------------------------------ | ------------------------ | ------------------------------------------- |
| `loadPage`     | `({ query, page, pageSize, signal }) => Promise<RemotePage>` | required                 | honour `signal`                             |
| `value`        | `string \| null`                                             | none                     | controlled                                  |
| `defaultValue` | `string \| null`                                             | `null`                   | uncontrolled                                |
| `onChange`     | `(value, option) => void`                                    | none                     | keep `option` to show its label later       |
| `valueLabel`   | `string`                                                     | none                     | label for a value not in the loaded results |
| `prefix`       | `string`                                                     | none                     | goes before the chosen label: "Made by: …"  |
| `pageSize`     | `number`                                                     | `20`                     |                                             |
| `debounceMs`   | `number`                                                     | `250`                    | clearing the query is immediate             |
| `searchLabel`  | `string`                                                     | `'Search'`               |                                             |
| `errorText`    | `(error) => string`                                          | "Couldn't load results." |                                             |

`RemotePage` is `{ options, hasMore, total? }`. Give `total` when the API knows it (page-numbered); leave it out for cursor APIs and drive `hasMore`.

## Behaviour

- **Requests:** nothing loads until the popover opens. Each query or page runs one request. A newer request, closing the popover, or unmounting aborts the older one through its `AbortSignal`, and a late answer from an aborted request is dropped.
- **Paging:** a page belongs to one query and one opening, so a new query or a reopen starts at page 1 without an extra request.
- **States:** skeleton rows with a "Loading results" status; "No matches"; an error message (`role="alert"`) with Retry; the list.
- **Footer:** reuses `Pagination` (nav "Result pages"). The loader's `hasMore` alone decides Next, even with a known total; the total only feeds "Showing 21–40 of 46" and "Page 2 of 3". The last cursor page shows "End of list".
- **Current value:** the trigger shows the chosen option's label even after paging away. On first render it shows `valueLabel`, then the raw value.
- Keyboard, focus, IME and sizing follow `SearchSelect`.

## Do

- Plug it into `CompactPager`'s `jumpSlot` with `size="xs"` for a searchable jump (see the examples).

## Examples

`remoteSearchSelectExamples`: Paged results with known total, Cursor paging and end of list, Value off the current page, Error then retry, In CompactPager as the jump picker.
