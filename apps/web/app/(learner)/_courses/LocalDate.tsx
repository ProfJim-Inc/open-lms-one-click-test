'use client';

import { useSyncExternalStore, type JSX } from 'react';

const subscribe = () => () => undefined;
const inBrowser = () => true;
const onServer = () => false;

function format(iso: string, short: boolean, timeZone: string | undefined): string {
  const day = { day: 'numeric', month: 'short', timeZone } as const;
  const date = new Date(iso);
  if (!short) {
    return new Intl.DateTimeFormat('en-GB', { ...day, year: 'numeric' }).format(date);
  }
  const year = new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone });
  const thisYear = year.format(date) === year.format(new Date());
  const style = thisYear ? day : ({ ...day, year: 'numeric' } as const);
  return new Intl.DateTimeFormat('en-US', style).format(date);
}

/**
 * A day, such as "5 Dec 2026", or "Dec 5" when short and this year. The server draws it in UTC; once the page is live the browser
 * redraws it in the reader's own time zone, so every date on a page is formatted in one place.
 */
export function LocalDate({ iso, short = false }: { iso: string; short?: boolean }): JSX.Element {
  const live = useSyncExternalStore(subscribe, inBrowser, onServer);
  return <time dateTime={iso}>{format(iso, short, live ? undefined : 'UTC')}</time>;
}
