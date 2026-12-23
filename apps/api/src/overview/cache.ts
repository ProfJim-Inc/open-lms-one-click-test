export interface ShortCacheOptions {
  /** How long an answer is given again; 0 keeps nothing. */
  keepMs: number;
  /** The most answers held. The oldest goes first. */
  maxEntries: number;
  now?: () => number;
}

export interface ShortCache<T> {
  get(key: string, read: () => Promise<T>): Promise<T>;
}

interface Entry<T> {
  readAt: number;
  answer: Promise<T>;
}

/**
 * Answers kept in this process for a short time. Callers asking for the same key at once share
 * one read. A failed read is forgotten at once, so a fault is never served from memory.
 */
export function shortCache<T>({ keepMs, maxEntries, now = Date.now }: ShortCacheOptions) {
  // A Map keeps insertion order, so its first key is the oldest answer.
  const entries = new Map<string, Entry<T>>();
  const fresh = (entry: Entry<T> | undefined): entry is Entry<T> =>
    entry !== undefined && now() - entry.readAt < keepMs;

  const cache: ShortCache<T> = {
    get(key, read) {
      const held = entries.get(key);
      if (fresh(held)) {
        return held.answer;
      }
      entries.delete(key);
      const answer = read();
      if (keepMs <= 0) {
        return answer;
      }
      entries.set(key, { readAt: now(), answer });
      answer.catch(() => {
        if (entries.get(key)?.answer === answer) {
          entries.delete(key);
        }
      });
      while (entries.size > maxEntries) {
        entries.delete(entries.keys().next().value as string);
      }
      return answer;
    },
  };
  return cache;
}
