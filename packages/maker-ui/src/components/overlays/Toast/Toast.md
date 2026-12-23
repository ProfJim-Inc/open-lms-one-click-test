<!-- index: `ToastProvider` + `useToast()`; polite/assertive, pause, cap -->

# Toast

Saved and failed messages (v14 `.flags` / `.flag`): a `ToastProvider` holds the stack and `useToast()` adds to it.

```tsx
import { ToastProvider, useToast } from '@open-lms/maker-ui';

<ToastProvider inset={railWidth + 8}>
  <App />
</ToastProvider>;

const toast = useToast();
toast.success('Prompt saved.');
toast.error("Couldn't save. Check your connection.", {
  action: { label: 'Retry', onAction: save },
});
```

## ToastProvider props

| Prop           | Type                             | Default          | Notes                                         |
| -------------- | -------------------------------- | ---------------- | --------------------------------------------- |
| `max`          | `number`                         | `3`              | the oldest toast goes first                   |
| `placement`    | `'bottom-start' \| 'bottom-end'` | `'bottom-start'` |                                               |
| `inset`        | `number`                         | `24`             | px from the side edge (`--maker-toast-inset`) |
| `dismissLabel` | `string`                         | `'Dismiss'`      | name of each close button                     |

## useToast()

| Member    | Signature                   | Notes                                      |
| --------- | --------------------------- | ------------------------------------------ |
| `show`    | `(options) => id`           | `message`, `tone?`, `action?`, `duration?` |
| `success` | `(message, options?) => id` | polite                                     |
| `error`   | `(message, options?) => id` | assertive                                  |
| `dismiss` | `(id) => void`              |                                            |

`duration`: 5000ms by default, 8000ms for errors and toasts with an action; `null` keeps the toast until closed.

## Behaviour

- Two live regions stay mounted: errors go into `role="alert"` (assertive), the rest into `role="status"` (polite), so every new toast is announced. Errors sit above saved messages.
- Hovering or focusing the stack pauses every timer; each toast resumes with the time it had left.
- The action runs and dismisses the toast; every toast has a close button.
- Rises 8px in (250ms); none under reduced motion. Full width minus 16px below `sm`.

## Do

- Use for results of the user's own action: saved, archived (with Undo), failed (with Retry).

## Don't

- Don't use for errors that block the task; show them inline.
- Don't put more than one action in a toast.

## Examples

`toastExamples`: Saved, failed and undo (stack of 3).
