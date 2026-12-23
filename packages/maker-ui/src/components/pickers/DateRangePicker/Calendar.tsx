import { useRef } from 'react';
import type { JSX, KeyboardEvent } from 'react';
import { IconButton } from '../../actions/IconButton';
import { useFocusRescue } from '../../internal';
import { CalendarGrid, CalendarHead, CalendarRow, CalendarTitle, Weekday } from './Calendar.styles';
import { CalendarDay } from './CalendarDay';
import type { DayContext } from './CalendarDay';
import { monthTitle, weekdayHeaders } from './dateFormat';
import { isoParts, monthGrid } from './dateModel';
import type { WeekStart } from './dateModel';
import type { DateRangeLabels } from './dateRangeLabels';
import type { CalendarCursor } from './useCalendarCursor';
import { ChevronLeftIcon, ChevronRightIcon } from '../../../icons';

export interface CalendarProps {
  id: string;
  cursor: CalendarCursor;
  days: Omit<DayContext, 'month' | 'cursor'>;
  weekStart: WeekStart;
  labels: Pick<DateRangeLabels, 'previousMonth' | 'nextMonth'>;
  onKeyDown: (event: KeyboardEvent) => void;
}

const NAV = '[data-cal-nav]:not(:disabled)';

function MonthHead({ id, cursor, days, labels }: CalendarProps): JSX.Element {
  const month = cursor.cursor.slice(0, 7);
  const { min, max } = days.limits;
  const root = useRef<HTMLDivElement>(null);
  const { onFocus } = useFocusRescue(root, NAV);
  const step = (months: number) => () => cursor.stepMonth(months);
  return (
    <CalendarHead ref={root} onFocus={onFocus}>
      <IconButton
        aria-label={labels.previousMonth}
        data-cal-nav="previous"
        disabled={min !== undefined && month <= min.slice(0, 7)}
        onClick={step(-1)}
      >
        <ChevronLeftIcon />
      </IconButton>
      <CalendarTitle id={`${id}-month`} aria-live="polite">
        {monthTitle(cursor.cursor, days.locale)}
      </CalendarTitle>
      <IconButton
        aria-label={labels.nextMonth}
        data-cal-nav="next"
        disabled={max !== undefined && month >= max.slice(0, 7)}
        onClick={step(1)}
      >
        <ChevronRightIcon />
      </IconButton>
    </CalendarHead>
  );
}

/** Month heading and an ARIA date grid: arrows, PageUp/PageDown, Home/End, Enter picks. */
export function Calendar(props: CalendarProps): JSX.Element {
  const { id, cursor, days, weekStart, onKeyDown } = props;
  const { year, month } = isoParts(cursor.cursor);
  const ctx: DayContext = { ...days, month: cursor.cursor.slice(0, 7), cursor: cursor.cursor };
  return (
    <div>
      <MonthHead {...props} />
      <CalendarGrid
        ref={cursor.grid}
        role="grid"
        aria-multiselectable="true"
        aria-labelledby={`${id}-month`}
        onKeyDown={onKeyDown}
        onMouseLeave={() => days.onHover(null)}
      >
        <CalendarRow role="row">
          {weekdayHeaders(days.locale, weekStart).map((name) => (
            <Weekday key={name.long} role="columnheader" aria-label={name.long}>
              {name.short}
            </Weekday>
          ))}
        </CalendarRow>
        {monthGrid(year, month, weekStart).map((week) => (
          <CalendarRow key={week[0]} role="row">
            {week.map((day) => (
              <CalendarDay key={day} day={day} ctx={ctx} />
            ))}
          </CalendarRow>
        ))}
      </CalendarGrid>
    </div>
  );
}
