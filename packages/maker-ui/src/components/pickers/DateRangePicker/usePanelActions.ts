import type { KeyboardEvent } from 'react';
import type { IsoDate } from './dateModel';
import type { DateRangePreset } from './presets';
import type { CalendarCursor } from './useCalendarCursor';
import type { RangeDraftState } from './useRangeDraft';

export interface PanelActions {
  onPick: (day: IsoDate) => void;
  onPreset: (preset: DateRangePreset) => void;
  onCustom: () => void;
  onAny: () => void;
  onGridKeyDown: (event: KeyboardEvent) => void;
}

/** Wires the draft range to the calendar cursor: picks move focus, presets show their month. */
export function usePanelActions(draft: RangeDraftState, cursor: CalendarCursor): PanelActions {
  return {
    onPick: (day) => {
      if (draft.pick(day)) {
        cursor.focusDay(day);
      }
    },
    onPreset: (preset) => {
      const range = draft.applyPreset(preset);
      if (range) {
        cursor.showDay(range.end);
      }
    },
    onCustom: () => {
      draft.chooseCustom();
      cursor.focusDay(draft.draft.start ?? cursor.cursor);
    },
    onAny: draft.chooseAny,
    // Keyboard moves preview the range the same way hovering does.
    onGridKeyDown: (event) => cursor.onGridKeyDown(event, draft.hover),
  };
}
