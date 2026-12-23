import { readableTime } from '../_course/facts';

/** How much of a file has gone. */
export interface Sent {
  sentBytes: number;
  totalBytes: number;
}

const UNITS = ['KB', 'MB', 'GB'] as const;
const STEP = 1024;

/** "8 MB", "1.4 GB". */
export function readableSize(bytes: number): string {
  let value = bytes / STEP;
  let unit = 0;
  while (value >= STEP && unit < UNITS.length - 1) {
    value /= STEP;
    unit += 1;
  }
  const rounded =
    value < 10 && unit > 0
      ? value.toFixed(1).replace(/\.0$/, '')
      : String(Math.max(1, Math.round(value)));
  return `${rounded} ${UNITS[unit]}`;
}

/** Never 100 before every byte has gone. */
export const percentOf = ({ sentBytes, totalBytes }: Sent): number =>
  Math.floor((Math.min(sentBytes, totalBytes) / totalBytes) * 100);

export const sentText = ({ sentBytes, totalBytes }: Sent): string =>
  `${readableSize(sentBytes)} of ${readableSize(totalBytes)}`;

const MINUTE = 60;
export function timeLeft(seconds: number | null): string {
  if (seconds === null) {
    return '';
  }
  if (seconds < MINUTE) {
    return 'Less than a minute left';
  }
  return `About ${readableTime(Math.ceil(seconds / MINUTE) * MINUTE)} left`;
}
