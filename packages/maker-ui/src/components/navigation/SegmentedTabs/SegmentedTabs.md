<!-- index: pill tabs with counts; roving focus, Home/End; scroll arrows when narrow -->

# SegmentedTabs

Maker pill tabs (v14 `.chips` with counts, such as "Learners 864" or Live / Archived). The selected pill takes the selected-subtle fill, a teal edge and a check.

```tsx
import { SegmentedTabs } from '@open-lms/maker-ui';

<SegmentedTabs
  aria-label="People"
  items={[
    { value: 'learners', label: 'Learners', count: 864, controls: 'learners-panel' },
    { value: 'teachers', label: 'Teachers', count: 42 },
  ]}
  value={tab}
  onChange={setTab}
/>;
```

## Props

Extends `HTMLAttributes<HTMLDivElement>` (minus `onChange`, `defaultValue`). Name it with `aria-label` or `aria-labelledby`.

| Prop            | Type                           | Default           | Notes                                                                                    |
| --------------- | ------------------------------ | ----------------- | ---------------------------------------------------------------------------------------- |
| `items`         | `readonly SegmentedTab[]`      | required          | `value`, `label`, `count?`, `disabled?`, `href?`, `controls?`, `id?`                     |
| `value`         | `string`                       | none              | controlled                                                                               |
| `defaultValue`  | `string`                       | first enabled tab | uncontrolled                                                                             |
| `onChange`      | `(value) => void`              | none              |                                                                                          |
| `activation`    | `'automatic' \| 'manual'`      | `'automatic'`     | manual: arrows move focus, Enter or Space selects                                        |
| `variant`       | `'pills' \| 'segmented'`       | `'pills'`         | segmented: equal-width options on an inset track, no check; for 2–3 modes                |
| `linkComponent` | `ElementType`                  | `'a'`             | draws the tabs that carry an `href`, such as a router Link                               |
| `labels`        | `Partial<SegmentedTabsLabels>` | English           | names of the scroll arrows: `scrollBack`, `scrollForward` (`defaultSegmentedTabsLabels`) |

## Behaviour

- `role="tablist"` of `role="tab"` buttons with `aria-selected`, `aria-controls` from `controls`, and an `id` (yours or generated) a panel can point back to.
- Roving tabindex: one tab stop, on the selected tab. ArrowLeft/ArrowRight wrap and skip disabled tabs; Home and End jump to the ends.
- Disabled tabs carry `aria-disabled`; arrows skip them and clicks do nothing.
- A tab with an `href` is a real link, drawn through `linkComponent`, with the same look, `role="tab"`, `aria-selected` and tab stop: it opens in a new tab, its address can be copied, and a router can prefetch it. A plain click, Enter or Space follows it and calls `onChange`; a ctrl, cmd, shift, alt or middle click is left to the browser and changes nothing.
- The arrow keys, Home and End only move focus onto a link tab, even with `activation="automatic"`: an arrow press never loads a page. Enter or Space then follows it. Tabs without an `href` are selected by the arrows as before.
- One row that scrolls sideways inside its own box when narrow; the page never widens. The native scrollbar is hidden.
- When pills are hidden past an end, that end fades out and shows a round arrow that scrolls the row a 240px step (a jump under reduced motion). Only an end with more pills gets one: none at all when every pill fits. The arrows lie over the row, so the pills never move when one appears, and sit outside the tablist as plain buttons named by `labels`.
- The selected pill is brought into view on first render and whenever the selection changes, and so is a pill the keyboard moves focus to. Only the row scrolls, never the page.
- When a focused arrow goes away because the row reached that end, focus moves to the selected tab.
- `className`, `style`, `ref` and the other attributes land on the `role="tablist"` row; to size the pills variant, size its parent.
- The `segmented` variant never scrolls and has no arrows.

## Do

- Use for switching views or status filters with counts.

## Don't

- Don't use for multi-select filters; those are toggle chips.

## Examples

`segmentedTabsExamples`: With counts and panels, Segmented (equal-width modes), Status filter, Disabled tab, Manual activation, Link tabs, Scrolls when narrow, Narrow with a later tab selected.
