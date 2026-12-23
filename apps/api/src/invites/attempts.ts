export interface AttemptLimit {
  /** How many tries one key gets within `windowMs`. */
  most: number;
  windowMs: number;
}

export interface AttemptCap {
  /** Counts one try. False when the key has used all of its tries for now. */
  take(key: string): boolean;
  /** How many keys are being counted. */
  size(): number;
}

interface Counted {
  tries: number;
  /** When this key starts again, counted from its first try. */
  until: number;
}

/**
 * A few tries per key, then none until the time is over. Kept in this process: enough to stop one
 * link being hammered, and with several API instances each counts its own.
 */
export function attemptCap(limit: AttemptLimit, now: () => number = Date.now): AttemptCap {
  const counted = new Map<string, Counted>();
  const forgetOld = (at: number): void => {
    for (const [key, { until }] of counted) {
      if (until <= at) {
        counted.delete(key);
      }
    }
  };
  return {
    size: () => counted.size,
    take(key) {
      const at = now();
      forgetOld(at);
      const held = counted.get(key) ?? { tries: 0, until: at + limit.windowMs };
      if (held.tries >= limit.most) {
        return false;
      }
      counted.set(key, { ...held, tries: held.tries + 1 });
      return true;
    },
  };
}
