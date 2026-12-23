'use client';

import { createContext, useContext } from 'react';

/** What a player calls the thing it plays. */
export type Played = 'course' | 'item';

export const PlayedContext = createContext<Played>('course');

/** The players' sentences are written for a course; of an item they say the same. */
export const inWordsOf = (played: Played, text: string): string =>
  played === 'course' ? text : text.replaceAll(/\bcourse\b/g, 'item');

export function useWords(): (text: string) => string {
  const played = useContext(PlayedContext);
  return (text) => inWordsOf(played, text);
}
