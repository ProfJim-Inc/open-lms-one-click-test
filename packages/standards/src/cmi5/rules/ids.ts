import { type Cmi5Clock } from './types.js';

export function idSource(clock: Cmi5Clock): () => string {
  return clock.newId ?? (() => crypto.randomUUID());
}

export function secondsBetween(from: string, to: string): number {
  const seconds = (Date.parse(to) - Date.parse(from)) / 1000;
  return seconds > 0 ? Math.round(seconds * 100) / 100 : 0;
}
