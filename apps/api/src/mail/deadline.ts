/**
 * The answer of `work`, or of `onLate` when `work` has not ended `ms` after this was called.
 * `onLate` runs at most once, at the deadline, and is the place to stop the work.
 */
export function withDeadline<T>(work: Promise<T>, ms: number, onLate: () => T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  }).then(onLate);
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
