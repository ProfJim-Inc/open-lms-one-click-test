const WINDOW_MS = 20_000;
const ENOUGH_MS = 4000;

/** How long the rest will take at the speed of the last twenty seconds, or null while unknown. */
export function createPace() {
  let samples: { at: number; bytes: number }[] = [];
  return {
    secondsLeft(at: number, sentBytes: number, totalBytes: number): number | null {
      const last = samples.at(-1);
      // Fewer bytes than before: a part was lost, so the old speed says nothing.
      if (last && sentBytes < last.bytes) {
        samples = [];
      }
      samples.push({ at, bytes: sentBytes });
      samples = samples.filter((sample) => at - sample.at <= WINDOW_MS);
      const first = samples[0];
      if (!first || at - first.at < ENOUGH_MS || sentBytes === first.bytes) {
        return null;
      }
      const perMs = (sentBytes - first.bytes) / (at - first.at);
      return Math.ceil((totalBytes - sentBytes) / perMs / 1000);
    },
  };
}
