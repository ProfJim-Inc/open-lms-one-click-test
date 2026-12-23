<!-- index: titled card region with actions; danger-zone tone -->

# SectionCard

Titled card section (v14 `.card` + `.chead`) for settings, theme and billing pages, with an optional danger-zone tone.

```tsx
<SectionCard
  title="Languages"
  description="English is always on."
  actions={
    <Button size="sm" variant="secondary">
      Edit
    </Button>
  }
>
  {fields}
</SectionCard>
```

## Props

Extends `HTMLAttributes<HTMLElement>` (without `title`).

| Prop           | Type                    | Default     | Notes                                 |
| -------------- | ----------------------- | ----------- | ------------------------------------- |
| `title`        | `ReactNode`             | required    | heading; also names the region        |
| `description`  | `ReactNode`             | —           | under the title                       |
| `actions`      | `ReactNode`             | —           | right of the title; wraps when narrow |
| `tone`         | `'default' \| 'danger'` | `'default'` | danger: error edge and heading colour |
| `headingLevel` | `2 \| 3 \| 4`           | `2`         |                                       |

## Behaviour

- A `section` labelled by its heading, so it is a named region.
- Card paper, hairline edge, 16px radius, 32px padding (20 below 760px).
- No body is drawn when `children` is `null` or `undefined`; a numeric `0` still renders (as do `description` and `actions`).

## Don't

- Don't use the danger tone for anything but destructive settings.

## Examples

`sectionCardExamples`: Settings section, Title only, Danger zone.
