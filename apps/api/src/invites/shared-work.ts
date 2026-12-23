export type Shared<T> = (key: string, work: () => Promise<T>) => Promise<T>;

/** Work with one key is under way once: whoever asks meanwhile gets what that one comes to. */
export function sharedByKey<T>(): Shared<T> {
  const underWay = new Map<string, Promise<T>>();
  return (key, work) => {
    const running = underWay.get(key);
    if (running) {
      return running;
    }
    const mine = work().finally(() => underWay.delete(key));
    underWay.set(key, mine);
    return mine;
  };
}
