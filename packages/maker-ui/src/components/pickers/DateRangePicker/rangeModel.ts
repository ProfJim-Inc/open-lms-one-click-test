import type { DateRange, IsoDate } from './dateModel';

/** A range being picked: `end` stays null until the second click. */
export interface RangeDraft {
  start: IsoDate | null;
  end: IsoDate | null;
}

/** Days the user may pick. */
export interface DateLimits {
  min?: IsoDate;
  max?: IsoDate;
  isDateDisabled?: (iso: IsoDate) => boolean;
}

/** The highlighted run of days; `previewEnd` is the hovered day while the end is still open. */
export interface RangeSpan {
  from: IsoDate;
  to: IsoDate;
  previewEnd: IsoDate | null;
}

export type DayMark = 'start' | 'middle' | 'end' | 'single' | null;

function ordered(a: IsoDate, b: IsoDate): DateRange {
  return a <= b ? { start: a, end: b } : { start: b, end: a };
}

/** First pick starts a range; the second ends it in date order; a third starts over. */
export function pickDay(draft: RangeDraft, day: IsoDate): RangeDraft {
  if (draft.start === null || draft.end !== null) {
    return { start: day, end: null };
  }
  return ordered(draft.start, day);
}

/** Days to highlight: the picked range, or the start plus a hover preview. */
export function rangeSpan(draft: RangeDraft, hover: IsoDate | null): RangeSpan | null {
  if (draft.start === null) {
    return null;
  }
  if (draft.end !== null) {
    return { from: draft.start, to: draft.end, previewEnd: null };
  }
  if (hover === null || hover === draft.start) {
    return { from: draft.start, to: draft.start, previewEnd: null };
  }
  const { start, end } = ordered(draft.start, hover);
  return { from: start, to: end, previewEnd: hover };
}

/** The picked day of a preview (its other edge is the hover), else null. */
export function previewAnchor(span: RangeSpan | null): IsoDate | null {
  if (!span?.previewEnd) {
    return null;
  }
  return span.previewEnd === span.from ? span.to : span.from;
}

export function spanContains(span: RangeSpan | null, day: IsoDate): boolean {
  return span !== null && day >= span.from && day <= span.to;
}

/** Where a day sits in the span. */
export function dayMark(day: IsoDate, span: RangeSpan | null): DayMark {
  if (!span || !spanContains(span, day)) {
    return null;
  }
  if (span.from === span.to) {
    return 'single';
  }
  if (day === span.from) {
    return 'start';
  }
  return day === span.to ? 'end' : 'middle';
}

export function isOutOfBounds(day: IsoDate, { min, max }: DateLimits): boolean {
  return (min !== undefined && day < min) || (max !== undefined && day > max);
}

export function isDayDisabled(day: IsoDate, limits: DateLimits): boolean {
  return isOutOfBounds(day, limits) || Boolean(limits.isDateDisabled?.(day));
}

/** Both ends can be picked under the current limits. */
export function rangeAllowed(range: DateRange, limits: DateLimits): boolean {
  return !isDayDisabled(range.start, limits) && !isDayDisabled(range.end, limits);
}

export function sameRange(a: RangeDraft | null, b: RangeDraft | null): boolean {
  return a !== null && b !== null && a.start === b.start && a.end === b.end;
}
