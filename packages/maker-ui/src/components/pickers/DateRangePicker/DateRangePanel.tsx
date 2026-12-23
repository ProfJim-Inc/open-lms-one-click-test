import type { JSX } from 'react';
import { Button } from '../../actions/Button';
import { Calendar } from './Calendar';
import type { DateRange, IsoDate, WeekStart } from './dateModel';
import type { DateRangeLabels } from './dateRangeLabels';
import {
  FootActions,
  PanelFoot,
  PanelHint,
  PanelLayout,
  PanelMain,
} from './DateRangePicker.styles';
import { PresetChips } from './PresetChips';
import type { DateRangePreset } from './presets';
import type { DateLimits } from './rangeModel';
import { useCalendarCursor } from './useCalendarCursor';
import { usePanelActions } from './usePanelActions';
import { useRangeDraft } from './useRangeDraft';
import type { RangeDraftState } from './useRangeDraft';

export interface DateRangePanelProps {
  id: string;
  initial: DateRange | null;
  presets: readonly DateRangePreset[];
  today: IsoDate;
  limits: DateLimits;
  weekStart: WeekStart;
  locale: string | undefined;
  labels: DateRangeLabels;
  onApply: (range: DateRange, presetId: string | null) => void;
  onCancel: () => void;
  /** Offer "Any date"; applying it calls `onApplyAny`. */
  allowAny?: boolean;
  onApplyAny?: () => void;
}

function hintText(draft: RangeDraftState, labels: DateRangeLabels): string {
  return draft.draft.start && !draft.draft.end ? labels.pickEnd : labels.pickStart;
}

interface FootProps {
  draft: RangeDraftState;
  props: DateRangePanelProps;
}

function Foot({ draft, props }: FootProps): JSX.Element {
  const { labels, locale, onApply, onCancel } = props;
  const { complete, applicable, activeId } = draft;
  // An out-of-limits draft stays on screen to be corrected but cannot be applied.
  const apply = () => {
    if (draft.any) {
      props.onApplyAny?.();
      return;
    }
    if (applicable) {
      onApply(applicable, activeId === 'custom' ? null : activeId);
    }
  };
  return (
    <PanelFoot>
      <span>{complete ? labels.summary(complete, locale) : null}</span>
      <FootActions>
        <Button variant="secondary" size="sm" onClick={onCancel}>
          {labels.cancel}
        </Button>
        <Button size="sm" disabled={!applicable && !draft.any} onClick={apply}>
          {labels.apply}
        </Button>
      </FootActions>
    </PanelFoot>
  );
}

/** Popover body: preset chips, the month grid and Apply / Cancel. */
export function DateRangePanel(props: DateRangePanelProps): JSX.Element {
  const { id, initial, presets, today, limits, weekStart, locale, labels } = props;
  const draft = useRangeDraft({ initial, presets, today, limits, allowAny: props.allowAny });
  const cursor = useCalendarCursor(initial?.end ?? today, { weekStart, ...limits });
  const actions = usePanelActions(draft, cursor);
  const days = {
    today,
    span: draft.span,
    limits,
    locale,
    onPick: actions.onPick,
    onHover: draft.hover,
  };
  return (
    <PanelLayout>
      <PresetChips
        presets={presets}
        activeId={draft.activeId}
        label={labels.presets}
        customLabel={labels.custom}
        onPreset={actions.onPreset}
        onCustom={actions.onCustom}
        any={props.allowAny ? { label: labels.anyDate, onPress: actions.onAny } : undefined}
      />
      <PanelMain>
        <PanelHint aria-live="polite">{hintText(draft, labels)}</PanelHint>
        <Calendar
          id={id}
          cursor={cursor}
          days={days}
          weekStart={weekStart}
          labels={labels}
          onKeyDown={actions.onGridKeyDown}
        />
      </PanelMain>
      <Foot draft={draft} props={props} />
    </PanelLayout>
  );
}
