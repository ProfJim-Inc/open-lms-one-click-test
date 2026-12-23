import type { JSX } from 'react';
import { FieldFrame, useControllableState, useFieldId } from '../../internal';
import { todayIso } from './dateModel';
import type { DateRange } from './dateModel';
import { DateRangePanel } from './DateRangePanel';
import { defaultDateRangeLabels } from './dateRangeLabels';
import type { DateRangePickerProps } from './DateRangePicker.types';
import { DateRangeTrigger } from './DateRangeTrigger';
import { PickerPopover } from './PickerPopover';
import { defaultDateRangePresets, presetName } from './presets';
import { usePopoverToggle } from './usePopoverToggle';

const DEFAULT_PRESETS = defaultDateRangePresets();

function usePickerValue(props: DateRangePickerProps) {
  const [value, setValue] = useControllableState<DateRange | null>({
    value: props.value,
    defaultValue: props.defaultValue ?? null,
  });
  const commit = (range: DateRange, presetId: string | null): void => {
    setValue(range);
    props.onChange?.(range, presetId);
  };
  const clear = (): void => {
    setValue(null);
    props.onClear?.();
  };
  return { value, commit, clear };
}

/** The picker's presets, today and limits, with their defaults. */
function pickerSetup(props: DateRangePickerProps) {
  return {
    presets: props.presets ?? DEFAULT_PRESETS,
    today: props.today ?? todayIso(),
    limits: { min: props.min, max: props.max, isDateDisabled: props.isDateDisabled },
  };
}

/** The panel's Apply, Cancel and "Any date": each closes the popover and returns focus. */
function panelActions(
  { commit, clear }: Pick<ReturnType<typeof usePickerValue>, 'commit' | 'clear'>,
  pop: ReturnType<typeof usePopoverToggle>,
) {
  return {
    onApply: (range: DateRange, presetId: string | null): void => {
      commit(range, presetId);
      pop.close(true);
    },
    onCancel: () => pop.close(true),
    onApplyAny: () => {
      clear();
      pop.close(true);
    },
  };
}

/** Analytics date range: a Maker field that opens preset chips and a month grid. */
export function DateRangePicker(props: DateRangePickerProps): JSX.Element {
  const { label, hint, error, locale = 'en-GB', weekStartsOn = 1 } = props;
  const id = useFieldId(props.id);
  const labels = { ...defaultDateRangeLabels, ...props.labels };
  const { value, commit, clear } = usePickerValue(props);
  const pop = usePopoverToggle();
  const { presets, today, limits } = pickerSetup(props);
  // A value that is a preset's range reads as that preset ("Last 7 days"), as in v14.
  const presetLabel = value ? presetName(presets, value, today, limits) : undefined;
  const actions = panelActions({ commit, clear }, pop);
  const frame = { id, label, hint, error, className: props.className };
  return (
    <FieldFrame {...frame} labelAs="span">
      <DateRangeTrigger {...{ props, id, value, presetLabel, labels, pop }} />
      <PickerPopover
        open={pop.open}
        anchor={pop.anchor}
        label={labels.dialog}
        onClose={pop.dismiss}
      >
        <DateRangePanel
          id={id}
          initial={value}
          presets={presets}
          today={today}
          limits={limits}
          weekStart={weekStartsOn}
          locale={locale}
          labels={labels}
          allowAny={props.allowAnyDate}
          {...actions}
        />
      </PickerPopover>
    </FieldFrame>
  );
}
