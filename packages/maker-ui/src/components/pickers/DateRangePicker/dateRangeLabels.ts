import { formatRange } from './dateFormat';
import { dayCount } from './dateModel';
import type { DateRange } from './dateModel';

/** Every string DateRangePicker renders; pass a partial set to translate. */
export interface DateRangeLabels {
  /** Trigger text with no range. */
  placeholder: string;
  /** Name of the popover dialog. */
  dialog: string;
  /** Name of the preset chip group. */
  presets: string;
  /** The chip that keeps the calendar for a hand-picked range. */
  custom: string;
  /** The chip that clears the range (with `allowAnyDate`). */
  anyDate: string;
  /** Trigger text with no range, after a prefix: "Started: any date". */
  anyDateValue: string;
  previousMonth: string;
  nextMonth: string;
  apply: string;
  cancel: string;
  /** Hint while the start or end is next. */
  pickStart: string;
  pickEnd: string;
  /** Footer text for a complete range. */
  summary: (range: DateRange, locale: string | undefined) => string;
}

const plural = new Intl.PluralRules('en');

function summaryText(range: DateRange, locale: string | undefined): string {
  const days = dayCount(range);
  const noun = plural.select(days) === 'one' ? 'day' : 'days';
  return `${formatRange(range, locale)} · ${days} ${noun}`;
}

export const defaultDateRangeLabels: DateRangeLabels = {
  placeholder: 'Pick dates',
  dialog: 'Choose dates',
  presets: 'Quick ranges',
  custom: 'Custom',
  anyDate: 'Any date',
  anyDateValue: 'any date',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  apply: 'Apply',
  cancel: 'Cancel',
  pickStart: 'Pick the start date',
  pickEnd: 'Pick the end date',
  summary: summaryText,
};
