import { parseArgs } from 'node:util';
import { DEFAULT_PEOPLE, type SampleOptions } from './context.js';
import { SampleDataError } from './reason.js';

export type Command =
  | { name: 'load'; people?: string; today?: string; addressFrom?: string }
  | { name: 'remove'; force: boolean; addressFrom?: string };

/** The command line, or nothing when it is not one of the two commands with its own options. */
export function parseCommand(args: readonly string[]): Command | undefined {
  try {
    const { values, positionals } = parseArgs({
      // pnpm passes a `--` typed before the options straight through.
      args: args.filter((arg) => arg !== '--'),
      allowPositionals: true,
      options: {
        people: { type: 'string' },
        today: { type: 'string' },
        force: { type: 'boolean' },
        // Not `--env-file`: Node takes that for itself wherever it stands, and loads the whole file.
        'address-from': { type: 'string' },
      },
    });
    const { people, today, force, 'address-from': addressFrom } = values;
    const [name] = positionals;
    if (positionals.length !== 1) {
      return undefined;
    }
    if (name === 'load' && force === undefined) {
      return { name, people, today, addressFrom };
    }
    const forLoad = people !== undefined || today !== undefined;
    return name === 'remove' && !forLoad ? { name, force: force ?? false, addressFrom } : undefined;
  } catch {
    return undefined;
  }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
// Digits only: a number parser would also take 1e3, 0x40 and " 60 ".
const WHOLE = /^\d{1,9}$/;

export const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

function dateOf(day: string): Date {
  const date = new Date(`${day}T00:00:00Z`);
  // 2026-02-31 is read as a day in March, so the date must read back as it was typed.
  if (!DAY.test(day) || Number.isNaN(date.getTime()) || dayOf(date) !== day) {
    throw new SampleDataError('--today must be a date written as YYYY-MM-DD');
  }
  return date;
}

function countOf(people: string | undefined): number {
  if (people === undefined) {
    return DEFAULT_PEOPLE;
  }
  return WHOLE.test(people) ? Number(people) : Number.NaN;
}

/** What to make, from the options as typed. The clock is read only when `--today` is not given. */
export function sampleOptions(
  { people, today }: { people?: string; today?: string },
  now: () => Date,
): SampleOptions {
  return { people: countOf(people), today: dateOf(today ?? dayOf(now())) };
}
