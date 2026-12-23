import type { ChartDatum } from '../ChartFrame/ChartFrame.types';

/** v14 overview: sessions per day this week. */
export const SESSIONS_BY_DAY: readonly ChartDatum[] = [
  { day: 'Sun', sessions: 81 },
  { day: 'Mon', sessions: 168 },
  { day: 'Tue', sessions: 192 },
  { day: 'Wed', sessions: 176 },
  { day: 'Thu', sessions: 205 },
  { day: 'Fri', sessions: 158 },
  { day: 'Today', sessions: 224 },
];

/** Two series over eight weeks; week 6 is unknown. */
export const MINUTES_BY_WEEK: readonly ChartDatum[] = [
  { week: 'W1', practice: 1820, roleplay: 640 },
  { week: 'W2', practice: 2140, roleplay: 720 },
  { week: 'W3', practice: 1990, roleplay: 910 },
  { week: 'W4', practice: 2460, roleplay: 1040 },
  { week: 'W5', practice: 2710, roleplay: 980 },
  { week: 'W6', practice: null, roleplay: null },
  { week: 'W7', practice: 2950, roleplay: 1260 },
  { week: 'W8', practice: 3180, roleplay: 1390 },
];

// 6 Nov … 4 Dec, then Today: thirty days.
const novemberDay = (i: number): string => (i < 25 ? `${i + 6} Nov` : `${i - 24} Dec`);

/** Sessions per day over thirty days ending today. */
export const SESSIONS_BY_DAY_30: readonly ChartDatum[] = Array.from({ length: 30 }, (_, i) => ({
  day: i === 29 ? 'Today' : novemberDay(i),
  sessions: 120 + ((i * 37) % 90),
}));

/** Every 7th day counted back from today, so today is always labelled. */
export const WEEKLY_TICKS: readonly string[] = SESSIONS_BY_DAY_30.filter(
  (_, i) => (29 - i) % 7 === 0,
).map((datum) => String(datum.day));

export const MINUTES_SERIES = [
  { key: 'practice', label: 'Practice' },
  { key: 'roleplay', label: 'Role-play' },
] as const;
