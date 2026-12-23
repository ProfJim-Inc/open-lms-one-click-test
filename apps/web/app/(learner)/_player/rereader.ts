/** Decides when a course is read again while its content works on it, and never too often. */
export interface Rereader {
  /** Reads within this time. Asking again before it has read changes nothing, unless sooner. */
  within(ms: number): void;
  /** Reads after the content was closed, and once more for a save that took longer. */
  settle(): void;
  stop(): void;
}

const SETTLE_MS = [1000, 4000];

export function rereader(read: () => void): Rereader {
  const settling = new Set<ReturnType<typeof setTimeout>>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let due = Number.POSITIVE_INFINITY;
  return {
    within(ms) {
      const at = Date.now() + ms;
      if (at >= due) {
        return;
      }
      clearTimeout(timer);
      due = at;
      timer = setTimeout(() => {
        due = Number.POSITIVE_INFINITY;
        read();
      }, ms);
    },
    settle() {
      SETTLE_MS.forEach((ms) => settling.add(setTimeout(read, ms)));
    },
    stop() {
      clearTimeout(timer);
      settling.forEach((one) => clearTimeout(one));
      settling.clear();
      due = Number.POSITIVE_INFINITY;
    },
  };
}
