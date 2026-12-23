import { sendCheck, type Refused } from './send';

const FIRST_MS = 5_000;
const EVERY_MS = 10_000;
const UNTIL_MS = 3 * 60_000;
// Asking again cannot change these.
const FINAL = new Set(['unauthenticated', 'forbidden']);

export type Found = { kind: 'saved' } | { kind: 'not_saved' } | { kind: 'unknown'; why: Refused };

const pause = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const stop = (): void => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', stop, { once: true });
  });

const isOver = (found: Found): boolean =>
  found.kind === 'saved' || (found.kind === 'unknown' && FINAL.has(found.why.code));

async function look(bytes: Blob, signal: AbortSignal): Promise<Found> {
  const end = await sendCheck(bytes, signal);
  if (!end.ok) {
    return { kind: 'unknown', why: end };
  }
  return { kind: end.answer.counts.new === 0 ? 'saved' : 'not_saved' };
}

/**
 * After an import whose answer never came: whether it was saved. The API adds everyone of a file
 * in one go, so the import is through once a check of the same file finds nobody new.
 */
export async function findOut(bytes: Blob, signal: AbortSignal): Promise<Found> {
  const until = Date.now() + UNTIL_MS;
  await pause(FIRST_MS, signal);
  let found = await look(bytes, signal);
  while (!signal.aborted && !isOver(found) && Date.now() < until) {
    await pause(EVERY_MS, signal);
    found = await look(bytes, signal);
  }
  return found;
}
