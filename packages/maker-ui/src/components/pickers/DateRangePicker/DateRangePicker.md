<!-- index: presets + month grid; ARIA grid keys; min/max/disabled; Intl; week start -->

# DateRangePicker

Analytics date range (v14 `.msel.dr` trigger, `.drp` popover): a Maker field button that opens preset chips, a one-month ARIA date grid and Apply / Cancel.

```tsx
import { DateRangePicker, defaultDateRangePresets } from '@open-lms/maker-ui';

<DateRangePicker
  label="Date range"
  value={range}
  onChange={(next, presetId) => setRange(next)}
  presets={defaultDateRangePresets({ term: { start: '2026-09-01', end: '2026-12-18' } })}
  max={today}
/>;
```

Days are ISO strings (`'2026-11-18'`); the maths runs on UTC midnights, so time zones and daylight saving never move a day. No date library.

## Props

| Prop             | Type                                        | Default                   | Notes                                                 |
| ---------------- | ------------------------------------------- | ------------------------- | ----------------------------------------------------- |
| `label`          | `ReactNode`                                 | none                      | trigger is named "label + range"                      |
| `aria-label`     | `string`                                    | none                      | when there is no visible label                        |
| `value`          | `DateRange \| null`                         | none                      | controlled; `{ start, end }`, inclusive               |
| `defaultValue`   | `DateRange \| null`                         | `null`                    |                                                       |
| `onChange`       | `(range, presetId: string \| null) => void` | none                      | on Apply; `null` id for a hand-picked range           |
| `presets`        | `DateRangePreset[]`                         | Last 7 days, Last 30 days | Custom is always added last                           |
| `today`          | `IsoDate`                                   | local today               | presets and the today ring                            |
| `min` / `max`    | `IsoDate`                                   | none                      | outside days are disabled; keys and month steps clamp |
| `isDateDisabled` | `(day) => boolean`                          | none                      | such days cannot start or end a range                 |
| `weekStartsOn`   | `0–6`                                       | `1` (Monday)              |                                                       |
| `locale`         | `string`                                    | `'en-GB'`                 | month, weekday, day names and range text via `Intl`   |
| `labels`         | `Partial<DateRangeLabels>`                  | English                   | every string, including the footer summary            |
| `hint`, `error`  | `ReactNode`                                 | none                      | described by; error turns the field invalid           |
| `disabled`       | `boolean`                                   | `false`                   |                                                       |
| `allowAnyDate`   | `boolean`                                   | `false`                   | "Any date" chip first; Apply clears the range         |
| `onClear`        | `() => void`                                | none                      | on Apply of "Any date"                                |
| `prefix`         | `string`                                    | none                      | toolbar text "Started: Last 7 days" / "…: any date"   |
| `active`         | `boolean`                                   | set range with any-date   | teal "filter is set" look (v14 `.msel.on`)            |

Apply stays disabled while either end of the draft is outside `min` / `max` or disabled (for example after the limits change); the draft stays on screen to correct. A preset whose clamped range starts or ends on a disabled day is ignored.

Presets: `lastDays(id, label, n)` (today included), `fixedRange(id, label, range)`, `defaultDateRangePresets({ term, labels })`. A preset's range is clamped to `min` / `max`; the chip whose range equals the draft is pressed.

## Keyboard (ARIA date-picker grid)

- Trigger: Enter / Space opens; focus lands on the range end (or today).
- Arrows: day and week. PageUp / PageDown: month; with Shift, year. Home / End: week start / end (follows `weekStartsOn`).
- Enter / Space on a day: first press starts the range, second ends it (in date order), a third starts over.
- While the end is open, hovering or arrowing previews the range.
- Escape closes, discards the draft and returns focus to the trigger. Apply and Cancel also return focus. An outside click closes without moving focus.
- Tab stays inside the dialog (presets → month buttons → grid → Cancel / Apply).

## Accessibility

`role="dialog"` named "Choose dates"; `role="grid"` named by the month heading (`aria-live="polite"`); days are `gridcell` buttons with full names ("Wednesday, 18 November 2026"), `aria-selected`, `aria-current="date"` and `aria-disabled`. One day is in the tab order.

## Layout

Presets column (148px) beside the 304px month. At 680px and below the presets become a two-column row above the month and the popover clamps to the viewport. The popover flips above the trigger when there is no room below.

## Don't

- Don't apply on the second click; keep Apply so analytics refetch once.
- Don't pass `Date` objects; pass ISO days.

## Examples

`dateRangePickerExamples`: Last 30 days, Custom range, Empty, Term limits / weekends off / Sunday first, Spanish, Error, Disabled.
