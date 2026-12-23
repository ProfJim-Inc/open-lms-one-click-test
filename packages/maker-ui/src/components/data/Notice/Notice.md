<!-- index: an inline tinted message with a leading bar, inside a page, card or drawer -->

# Notice

An inline message inside a page, card or drawer (v14 `.msg`): a tinted panel with a 3px bar on
the leading edge. A leading `<b>` reads as the message's title.

## Props

| Prop       | Type                               | Default  | Notes                                                 |
| ---------- | ---------------------------------- | -------- | ----------------------------------------------------- |
| `tone`     | `'info' \| 'warning' \| 'neutral'` | `'info'` | `notice` additive tokens                              |
| `icon`     | `ReactNode`                        | none     | decorative, in the tone ink                           |
| `children` | `ReactNode`                        | required | the message                                           |
| `action`   | `ReactNode`                        | none     | one trailing small button; under the text when narrow |

## Don't

- Use it for a page-wide alert strip; v14 removed those (feedback 47).
- Stack several on one surface.

## Examples

`noticeExamples`: Warning, Info with an action, Neutral.
