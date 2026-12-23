export interface SampleOptions {
  /** How many people to make. The first 50 are the hand-made cast; the rest follow a rule. */
  people: number;
  /** The day every date is counted back from. The generator never reads the clock. */
  today: Date;
}

export const DEFAULT_PEOPLE = 50;
/** The cast needs this many people to hold every role, status and special case. */
export const MIN_PEOPLE = 50;
export const MAX_PEOPLE = 1_000_000;
/** The sample organisation was made this long before today; nothing in it is older. */
export const ORGANISATION_MADE_DAYS_AGO = 210;

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

/** A moment `days` before `today`, at a minute of the working day. */
export function daysBefore(today: Date, days: number, minuteOfDay = 9 * 60): Date {
  return new Date(today.getTime() - days * DAY + minuteOfDay * MINUTE);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

function mix(value: number): number {
  let x = (value + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * A whole number from 0 up to, not including, `below`. It depends only on the index and the
 * purpose, so person 7 is the same person whether 50 or 100,000 people are made.
 */
export function pick(index: number, purpose: number, below: number): number {
  return mix(mix(index) ^ Math.imul(purpose + 1, 0x27d4eb2f)) % below;
}

/** True for about `percent` in a hundred indexes. */
export const chance = (index: number, purpose: number, percent: number): boolean =>
  pick(index, purpose, 100) < percent;
