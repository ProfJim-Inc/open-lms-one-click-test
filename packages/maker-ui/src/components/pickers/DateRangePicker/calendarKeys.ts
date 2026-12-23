import { addDays, addMonths, clampDate, endOfWeek, startOfWeek } from './dateModel';
import type { IsoDate, WeekStart } from './dateModel';

export interface CalendarKey {
  key: string;
  shiftKey: boolean;
}

export interface CalendarBounds {
  weekStart: WeekStart;
  min?: IsoDate;
  max?: IsoDate;
}

type Move = (day: IsoDate, shift: boolean, weekStart: WeekStart) => IsoDate;

// ARIA date-picker grid keys; Shift+PageUp/PageDown step a year.
const MOVES: Record<string, Move> = {
  ArrowLeft: (d) => addDays(d, -1),
  ArrowRight: (d) => addDays(d, 1),
  ArrowUp: (d) => addDays(d, -7),
  ArrowDown: (d) => addDays(d, 7),
  PageUp: (d, shift) => addMonths(d, shift ? -12 : -1),
  PageDown: (d, shift) => addMonths(d, shift ? 12 : 1),
  Home: (d, _, start) => startOfWeek(d, start),
  End: (d, _, start) => endOfWeek(d, start),
};

/** The day a grid key moves focus to, kept inside min/max; null when the key does not navigate. */
export function calendarMove(
  event: CalendarKey,
  day: IsoDate,
  { weekStart, min, max }: CalendarBounds,
): IsoDate | null {
  const move = MOVES[event.key];
  return move ? clampDate(move(day, event.shiftKey, weekStart), min, max) : null;
}
