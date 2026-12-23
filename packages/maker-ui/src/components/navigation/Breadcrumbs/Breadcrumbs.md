<!-- index: links or buttons, `aria-current`, "…" collapse over 4, truncation -->

# Breadcrumbs

Maker breadcrumb trail (v14 folder path): tertiary-style links or buttons, chevron separators, current page last with `aria-current="page"`.

```tsx
import { Breadcrumbs } from '@open-lms/maker-ui';

<Breadcrumbs
  labels={{ nav: 'Folder path' }}
  linkComponent={NextLink}
  items={[
    { label: 'All prompts', href: '/prompts' },
    { label: 'Onboarding', href: '/prompts/onboarding' },
    { label: 'Welcome' },
  ]}
/>;
```

## Props

Extends `HTMLAttributes<HTMLElement>`.

| Prop            | Type                         | Default  | Notes                                                     |
| --------------- | ---------------------------- | -------- | --------------------------------------------------------- |
| `items`         | `readonly BreadcrumbItem[]`  | required | `label`, `href?`, `onClick?`, `key?`; the last is current |
| `maxItems`      | `number`                     | `4`      | longer trails show first, "…", last two                   |
| `linkComponent` | `ElementType`                | `'a'`    | a router Link for `href` crumbs                           |
| `labels`        | `Partial<BreadcrumbsLabels>` | English  | `nav` ("Breadcrumb"), `expand(hidden)` ("Show 3 more")    |

## Behaviour

- `href` renders a link; `onClick` alone renders a button; neither renders plain text.
- Over `maxItems`, the middle collapses into a "…" button (no menu). Activating it reveals the whole trail in place and moves focus to the first revealed crumb.
- Each crumb truncates at 240px with an ellipsis and keeps its full name as a `title`. The list wraps when narrow.
- Separators are decorative (`aria-hidden`).

## Don't

- Don't make the current page a link.

## Examples

`breadcrumbsExamples`: Buttons, Links with collapsed middle, Long names truncate, Single item.
