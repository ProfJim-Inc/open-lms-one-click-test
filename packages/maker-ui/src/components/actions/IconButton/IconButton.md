<!-- index: required `aria-label`; ghost + Button weights -->

# IconButton

Square, icon-only action. `aria-label` is required by the type; the icon is decorative.

```tsx
import { IconButton } from '@open-lms/maker-ui';

<IconButton aria-label="Close" onClick={close}><CloseIcon /></IconButton>
<Tooltip title="Upload"><IconButton aria-label="Upload" variant="secondary" size="md"><UploadIcon /></IconButton></Tooltip>
```

## Props

Extends `ButtonHTMLAttributes<HTMLButtonElement>`; `ref` and all handlers are forwarded, so MUI `Tooltip` can wrap it.

| Prop         | Type                                              | Default   | Notes                                                  |
| ------------ | ------------------------------------------------- | --------- | ------------------------------------------------------ |
| `aria-label` | `string`                                          | required  | the accessible name                                    |
| `children`   | `ReactNode`                                       | required  | the icon                                               |
| `variant`    | `'ghost' \| 'secondary' \| 'primary' \| 'danger'` | `'ghost'` | ghost = v14 `.ib`; the others share Button's paints    |
| `size`       | `'sm' \| 'md' \| 'lg'`                            | `'sm'`    | 32 / 40 / 48 px square; 44 px hit area on touch        |
| `loading`    | `boolean`                                         | `false`   | spinner replaces the icon, `aria-busy`, clicks ignored |

## States

- **Ghost:** rest `input.color.icon`; hover `input.color.optionHover` wash and `text.primary`; pressed adds `shadows.inset`; disabled `input.color.disabledText`.
- **Other variants:** same rest / hover / pressed / disabled as `Button`.
- **Focus-visible:** 2 px `border.focused` outline, 2 px offset.

## Do

- Write the label as the action ("Close", "Remove Ana"), not the icon name.
- Add a Tooltip with the same text when the icon is not self-evident.

## Don't

- Don't use it for the main action of a form; use `Button`.
- Don't put text in `children`.

## Examples

`iconButtonExamples`: Ghost, Variants, Sizes, Loading, Disabled.
