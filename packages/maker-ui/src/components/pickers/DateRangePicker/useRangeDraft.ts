import { useState } from 'react';
import type { DateRange, IsoDate } from './dateModel';
import { activePresetId, clampRange } from './presets';
import type { DateRangePreset } from './presets';
import { isDayDisabled, pickDay, rangeAllowed, rangeSpan } from './rangeModel';
import type { DateLimits, RangeDraft, RangeSpan } from './rangeModel';

export interface RangeDraftOptions {
  initial: DateRange | null;
  presets: readonly DateRangePreset[];
  today: IsoDate;
  limits: DateLimits;
  /** "Any date" is offered; with no initial range it starts pressed. */
  allowAny?: boolean;
}

export interface RangeDraftState {
  draft: RangeDraft;
  span: RangeSpan | null;
  /** Pressed chip: a preset id, 'custom', or 'any' (no range). */
  activeId: string;
  /** "Any date" is pressed: Apply clears the range. */
  any: boolean;
  /** The finished range, or null while the end is missing. */
  complete: DateRange | null;
  /** The finished range when both ends are allowed by the current limits, else null. */
  applicable: DateRange | null;
  pick: (day: IsoDate) => boolean;
  hover: (day: IsoDate | null) => void;
  applyPreset: (preset: DateRangePreset) => DateRange | null;
  chooseCustom: () => void;
  chooseAny: () => void;
}

const EMPTY: RangeDraft = { start: null, end: null };

const activeIdOf = (custom: boolean, matched: string | null): string =>
  custom || matched === null ? 'custom' : matched;

interface DraftSetters {
  draft: RangeDraft;
  setDraft: (draft: RangeDraft) => void;
  setHovered: (day: IsoDate | null) => void;
  setCustom: (custom: boolean) => void;
  setAny: (any: boolean) => void;
}

type DraftActions = Pick<RangeDraftState, 'pick' | 'applyPreset' | 'chooseCustom' | 'chooseAny'>;

/** What the chips and the month grid do to the draft. */
function draftActions(state: DraftSetters, today: IsoDate, limits: DateLimits): DraftActions {
  const { draft, setDraft, setHovered, setCustom, setAny } = state;
  return {
    pick: (day) => {
      if (isDayDisabled(day, limits)) {
        return false;
      }
      setAny(false);
      setDraft(pickDay(draft, day));
      setHovered(null);
      return true;
    },
    applyPreset: (preset) => {
      const clamped = clampRange(preset.range(today), limits);
      const range = clamped && rangeAllowed(clamped, limits) ? clamped : null;
      if (range) {
        setDraft(range);
        setCustom(false);
        setAny(false);
      }
      return range;
    },
    chooseCustom: () => {
      setCustom(true);
      setAny(false);
    },
    chooseAny: () => {
      setDraft(EMPTY);
      setCustom(false);
      setAny(true);
    },
  };
}

/** The range being edited in the open popover, apart from the applied value. */
export function useRangeDraft(options: RangeDraftOptions): RangeDraftState {
  const { initial, presets, today, limits } = options;
  const [draft, setDraft] = useState<RangeDraft>(initial ?? EMPTY);
  const [hovered, setHovered] = useState<IsoDate | null>(null);
  const [custom, setCustom] = useState(false);
  const [any, setAny] = useState(Boolean(options.allowAny) && initial === null);
  const actions = draftActions({ draft, setDraft, setHovered, setCustom, setAny }, today, limits);
  const matched = activePresetId(presets, draft, today, limits);
  const complete: DateRange | null =
    draft.start && draft.end ? { start: draft.start, end: draft.end } : null;
  return {
    draft,
    span: rangeSpan(draft, hovered),
    activeId: any ? 'any' : activeIdOf(custom, matched),
    any,
    complete,
    applicable: complete && rangeAllowed(complete, limits) ? complete : null,
    hover: setHovered,
    ...actions,
  };
}
