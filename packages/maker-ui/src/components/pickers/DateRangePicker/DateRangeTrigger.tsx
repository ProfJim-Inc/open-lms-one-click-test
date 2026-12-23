import type { JSX } from 'react';
import { describedBy, frameState } from '../../internal';
import { formatRange } from './dateFormat';
import type { DateRange } from './dateModel';
import type { DateRangeLabels } from './dateRangeLabels';
import { Trigger, TriggerValue } from './DateRangePicker.styles';
import type { DateRangePickerProps } from './DateRangePicker.types';
import type { PopoverToggle } from './usePopoverToggle';
import { CalendarIcon, ChevronDownIcon } from '../../../icons';

export interface DateRangeTriggerProps {
  props: DateRangePickerProps;
  id: string;
  value: DateRange | null;
  /** The active preset's name, shown instead of the dates. */
  presetLabel?: string;
  labels: DateRangeLabels;
  pop: PopoverToggle;
}

interface TextArgs {
  props: DateRangePickerProps;
  value: DateRange | null;
  presetLabel?: string;
  labels: DateRangeLabels;
}

/** "Last 7 days", the dates, or the empty text; after a prefix: "Started: any date". */
function triggerText({ props, value, presetLabel, labels }: TextArgs): string {
  const { prefix, allowAnyDate, locale = 'en-GB' } = props;
  if (value) {
    const text = presetLabel ?? formatRange(value, locale);
    return prefix ? `${prefix}: ${text}` : text;
  }
  if (!allowAnyDate) {
    return labels.placeholder;
  }
  return prefix ? `${prefix}: ${labels.anyDateValue}` : labels.anyDate;
}

/** The field button: calendar icon, range text, chevron; named by the label plus the range. */
export function DateRangeTrigger({
  props,
  id,
  value,
  presetLabel,
  labels,
  pop,
}: DateRangeTriggerProps): JSX.Element {
  const { label, hint, error, disabled } = props;
  const named = label ? { 'aria-labelledby': `${id}-label ${id}-value` } : {};
  return (
    <Trigger
      ref={pop.setAnchor}
      id={id}
      type="button"
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={pop.open}
      data-active={(props.active ?? (Boolean(props.allowAnyDate) && value !== null)) || undefined}
      aria-label={label ? undefined : props['aria-label']}
      {...named}
      aria-describedby={describedBy(id, { hint, error })}
      {...frameState({ error, disabled })}
      onClick={pop.toggle}
    >
      <CalendarIcon />
      <TriggerValue id={`${id}-value`} data-empty={(!value && !props.allowAnyDate) || undefined}>
        {triggerText({ props, value, presetLabel, labels })}
      </TriggerValue>
      <span data-chevron aria-hidden="true">
        <ChevronDownIcon />
      </span>
    </Trigger>
  );
}
