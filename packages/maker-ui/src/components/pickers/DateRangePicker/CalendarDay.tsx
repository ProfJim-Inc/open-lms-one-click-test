import type { JSX } from 'react';
import { DayCell } from './Calendar.styles';
import { dayLabel, dayNumber } from './dateFormat';
import type { IsoDate } from './dateModel';
import { dayMark, isDayDisabled, previewAnchor, spanContains } from './rangeModel';
import type { DateLimits, RangeSpan } from './rangeModel';

/** What every day cell needs to draw itself. */
export interface DayContext {
  month: string;
  cursor: IsoDate;
  today: IsoDate;
  span: RangeSpan | null;
  limits: DateLimits;
  locale: string | undefined;
  onPick: (day: IsoDate) => void;
  onHover: (day: IsoDate | null) => void;
}

// In a preview only the picked day counts as selected; the hovered edge is outlined.
function previewAttrs(day: IsoDate, span: RangeSpan | null) {
  const inPreview = Boolean(span?.previewEnd) && spanContains(span, day);
  return {
    unselected: inPreview && day !== previewAnchor(span),
    attrs: {
      'data-preview': inPreview || undefined,
      'data-preview-end': (inPreview && day === span?.previewEnd) || undefined,
    },
  };
}

function dayAttrs(day: IsoDate, ctx: DayContext) {
  const mark = dayMark(day, ctx.span);
  const { unselected, attrs } = previewAttrs(day, ctx.span);
  return {
    ...attrs,
    'data-day': day,
    'data-mark': mark ?? undefined,
    'data-outside': !day.startsWith(ctx.month) || undefined,
    'aria-selected': mark !== null && !unselected,
    'aria-current': day === ctx.today ? ('date' as const) : undefined,
    'aria-disabled': isDayDisabled(day, ctx.limits) || undefined,
  };
}

/** One day: a gridcell button in the roving tab order. */
export function CalendarDay({ day, ctx }: { day: IsoDate; ctx: DayContext }): JSX.Element {
  return (
    <DayCell
      type="button"
      role="gridcell"
      tabIndex={day === ctx.cursor ? 0 : -1}
      aria-label={dayLabel(day, ctx.locale)}
      {...dayAttrs(day, ctx)}
      onClick={() => ctx.onPick(day)}
      onMouseEnter={() => ctx.onHover(day)}
    >
      {dayNumber(day, ctx.locale)}
    </DayCell>
  );
}
