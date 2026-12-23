<!-- index: breadcrumbs, h1, description, actions, tabs; wraps on phone -->

# PageHeader

Top of a page (v14 `.ph`): breadcrumbs, the page heading, a one-line description, actions and tabs.

```tsx
<PageHeader
  breadcrumbs={<Breadcrumbs items={crumbs} />}
  title="People"
  description="Everyone who can use the coach."
  actions={<Button>Invite people</Button>}
  tabs={<SegmentedTabs aria-label="People" items={tabs} />}
/>
```

## Props

Extends `HTMLAttributes<HTMLDivElement>` (without `title`).

| Prop           | Type        | Default  | Notes                      |
| -------------- | ----------- | -------- | -------------------------- |
| `title`        | `ReactNode` | required | the page heading           |
| `description`  | `ReactNode` | —        | short line, capped at 62ch |
| `breadcrumbs`  | `ReactNode` | —        | above the title            |
| `actions`      | `ReactNode` | —        | right of the title         |
| `tabs`         | `ReactNode` | —        | below the title row        |
| `headingLevel` | `1 \| 2`    | `1`      | lower it only when nested  |

## Behaviour

- Title 36/500 (`pageTitle`), 28 below 760px and on a phone held sideways, 30 below 560px; long titles balance and break anywhere.
- The title row wraps: actions drop under the title when there is no room. Below 560px they always have their own row and the last button, the main one, fills it.
- Slots left `null` or `undefined` render nothing; a numeric `0` still renders.

## Examples

`pageHeaderExamples`: Title and description, Breadcrumbs and actions, With tabs, Long title wraps.
