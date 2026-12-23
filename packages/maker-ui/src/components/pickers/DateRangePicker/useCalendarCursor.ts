import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { calendarMove } from './calendarKeys';
import type { CalendarBounds } from './calendarKeys';
import { addMonths, clampDate } from './dateModel';
import type { IsoDate } from './dateModel';

export interface CalendarCursor {
  /** The day in the tab order; its month is the month on show. */
  cursor: IsoDate;
  grid: RefObject<HTMLDivElement | null>;
  /** Moves the cursor and focuses that day after render. */
  focusDay: (day: IsoDate) => void;
  /** Shows another month without moving focus off the month buttons. */
  stepMonth: (months: number) => void;
  /** Shows the month holding `day` without moving focus. */
  showDay: (day: IsoDate) => void;
  /** Grid keys; `onMove` hears the day focus moved to. */
  onGridKeyDown: (event: KeyboardEvent, onMove?: (day: IsoDate) => void) => void;
}

/** Roving focus over the day grid, focused on open. */
export function useCalendarCursor(start: IsoDate, bounds: CalendarBounds): CalendarCursor {
  const [cursor, setCursor] = useState(() => clampDate(start, bounds.min, bounds.max));
  const grid = useRef<HTMLDivElement>(null);
  const pending = useRef(true);
  useLayoutEffect(() => {
    if (pending.current) {
      pending.current = false;
      grid.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
    }
  });
  const focusDay = (day: IsoDate): void => {
    if (day === cursor) {
      grid.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
      return;
    }
    pending.current = true;
    setCursor(day);
  };
  const stepMonth = (months: number): void =>
    setCursor(clampDate(addMonths(cursor, months), bounds.min, bounds.max));
  const showDay = (day: IsoDate): void => setCursor(clampDate(day, bounds.min, bounds.max));
  const onGridKeyDown = (event: KeyboardEvent, onMove?: (day: IsoDate) => void): void => {
    const target = calendarMove(event, cursor, bounds);
    if (target === null) {
      return;
    }
    event.preventDefault();
    focusDay(target);
    onMove?.(target);
  };
  return { cursor, grid, focusDay, stepMonth, showDay, onGridKeyDown };
}
