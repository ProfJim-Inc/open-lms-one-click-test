<!-- index: clipboard copy with an in-place "Copied" -->

# CopyButton

A `Button` that puts text on the clipboard and confirms it in place: the label turns to "Copied" with a check for two seconds, and a hidden status announces it.

```tsx
import { CopyButton } from '@open-lms/maker-ui';

<CopyButton
  text={() => draft.text}
  label="Copy my text"
  onError={() => toast.error('Copy failed')}
/>;
```

## Props

`ButtonProps` (minus `onClick`, `children`, `startIcon`), plus:

| Prop          | Type                     | Default       | Notes                            |
| ------------- | ------------------------ | ------------- | -------------------------------- |
| `text`        | `string \| () => string` | required      | a function is read at click time |
| `label`       | `string`                 | required      | the button text                  |
| `copiedLabel` | `string`                 | `'Copied'`    | shown and announced after a copy |
| `copiedFor`   | `number`                 | `2000`        | ms the copied state lasts        |
| `onCopied`    | `() => void`             | none          |                                  |
| `onError`     | `(error) => void`        | none          | clipboard missing or refused     |
| `variant`     | Button variant           | `'secondary'` |                                  |

## Behaviour

- Uses `navigator.clipboard.writeText`; without it (an insecure origin) `onError` is called and the label stays.
- The copy icon swaps to a check while "Copied" shows, and the button carries `data-copied` for styling.

## Don't

- Don't copy secrets the person shouldn't see.

## Examples

`copyButtonExamples`: Secondary, Small tertiary.
