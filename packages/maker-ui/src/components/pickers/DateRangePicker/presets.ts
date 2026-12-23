import { addDays, clampDate } from './dateModel';
import type { DateRange, IsoDate } from './dateModel';
import { sameRange } from './rangeModel';
import type { DateLimits, RangeDraft } from './rangeModel';

/** A preset chip: its range is computed from today. */
export interface DateRangePreset {
  id: string;
  label: string;
  range: (today: IsoDate) => DateRange;
}

/** The last `days` days, today included. */
export function lastDays(id: string, label: string, days: number): DateRangePreset {
  return { id, label, range: (today) => ({ start: addDays(today, 1 - days), end: today }) };
}

/** A range that does not move with today, such as a school term. */
export function fixedRange(id: string, label: string, range: DateRange): DateRangePreset {
  return { id, label, range: () => range };
}

export interface DefaultPresetOptions {
  /** Adds a "This term" chip for this range. */
  term?: DateRange;
  labels?: { last7?: string; last30?: string; term?: string };
}

/** Last 7 days, Last 30 days, and This term when a term is given. */
export function defaultDateRangePresets(options: DefaultPresetOptions = {}): DateRangePreset[] {
  const { term, labels = {} } = options;
  const presets = [
    lastDays('7', labels.last7 ?? 'Last 7 days', 7),
    lastDays('30', labels.last30 ?? 'Last 30 days', 30),
  ];
  return term ? [...presets, fixedRange('term', labels.term ?? 'This term', term)] : presets;
}

/** The range cut to min/max; null when none of it is allowed. */
export function clampRange(range: DateRange, { min, max }: DateLimits): DateRange | null {
  const start = clampDate(range.start, min, max);
  const end = clampDate(range.end, min, max);
  const outside =
    (max !== undefined && range.start > max) || (min !== undefined && range.end < min);
  return outside ? null : { start, end };
}

/** The preset whose (clamped) range is the draft, or null for a custom range. */
export function activePresetId(
  presets: readonly DateRangePreset[],
  draft: RangeDraft,
  today: IsoDate,
  limits: DateLimits,
): string | null {
  const match = presets.find((p) => sameRange(clampRange(p.range(today), limits), draft));
  return match?.id ?? null;
}

/** The name of the preset whose range is `value` ("Last 7 days"), or undefined for a custom range. */
export function presetName(
  presets: readonly DateRangePreset[],
  value: RangeDraft,
  today: IsoDate,
  limits: DateLimits,
): string | undefined {
  const id = activePresetId(presets, value, today, limits);
  return presets.find((preset) => preset.id === id)?.label;
}
