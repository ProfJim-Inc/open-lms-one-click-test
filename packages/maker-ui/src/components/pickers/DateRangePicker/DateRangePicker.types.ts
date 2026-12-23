import type { ReactNode } from 'react';
import type { DateRange, IsoDate, WeekStart } from './dateModel';
import type { DateRangeLabels } from './dateRangeLabels';
import type { DateRangePreset } from './presets';

export interface DateRangePickerProps {
  /** Field label above the trigger. */
  label?: ReactNode;
  /** Accessible name when there is no visible label. */
  'aria-label'?: string;
  /** Controlled range; `null` for none. */
  value?: DateRange | null;
  /** Uncontrolled starting range. */
  defaultValue?: DateRange | null;
  /** Called on Apply with the range and the matching preset id (null for a custom range). */
  onChange?: (range: DateRange, presetId: string | null) => void;
  /**
   * Offers "Any date" first among the chips (v14 list filters). Applying it clears the range and
   * calls `onClear`; with no range the trigger reads "any date".
   */
  allowAnyDate?: boolean;
  /** Called on Apply of "Any date". */
  onClear?: () => void;
  /** The teal "filter is set" look; defaults to on when `allowAnyDate` and a range is set. */
  active?: boolean;
  /** Inline name before the trigger text, as v14 toolbars show it: "Started: Last 7 days". */
  prefix?: string;
  /** Preset chips; defaults to Last 7 days and Last 30 days. A Custom chip is always added. */
  presets?: readonly DateRangePreset[];
  /** Today, for presets and the today mark. Defaults to the local date. */
  today?: IsoDate;
  /** Earliest pickable day. */
  min?: IsoDate;
  /** Latest pickable day. */
  max?: IsoDate;
  /** Days that cannot start or end a range. */
  isDateDisabled?: (day: IsoDate) => boolean;
  /** First weekday: 0 Sunday … 6 Saturday. Defaults to 1 (Monday). */
  weekStartsOn?: WeekStart;
  /** BCP 47 locale for month, weekday and range text. Defaults to en-GB. */
  locale?: string;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<DateRangeLabels>;
  hint?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  /** Base id; derived ids name the label, value, hint and error. */
  id?: string;
  className?: string;
}
