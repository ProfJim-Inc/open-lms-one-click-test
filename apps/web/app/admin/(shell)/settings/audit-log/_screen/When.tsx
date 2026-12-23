'use client';

import type { JSX } from 'react';
import { useIsClient } from './useIsClient';

const TIME = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
const DAY = { ...TIME, day: 'numeric', month: 'short' } as const;
const FULL = { ...DAY, year: 'numeric' } as const;
const shapeOf = (parts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', parts);
const hereToday = shapeOf(TIME);
const hereThisYear = shapeOf(DAY);
const here = shapeOf(FULL);
const utc = shapeOf({ ...FULL, timeZone: 'UTC' });

function shapeFor(moment: Date, now: Date): Intl.DateTimeFormat {
  if (moment.toDateString() === now.toDateString()) {
    return hereToday;
  }
  return moment.getFullYear() === now.getFullYear() ? hereThisYear : here;
}

/**
 * A moment on the reader's own clock, without the date when it is today or the year when it is
 * this one. The server does not know that clock, so it says UTC.
 */
export function When({ at }: { at: string }): JSX.Element {
  const isClient = useIsClient();
  const moment = new Date(at);
  return (
    <time dateTime={at}>
      {isClient ? shapeFor(moment, new Date()).format(moment) : `${utc.format(moment)} UTC`}
    </time>
  );
}
