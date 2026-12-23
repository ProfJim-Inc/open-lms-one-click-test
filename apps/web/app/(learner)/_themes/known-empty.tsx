'use client';

import { useEffect } from 'react';
import type { LoadingScreen } from './types';

/** How each page ended the last time it showed. It lives as long as the tab stays on the site. */
const endedEmpty = new Map<LoadingScreen, boolean>();

/** Both are empty when the learner has no courses, so one tells about the other. */
const TWIN: Partial<Record<LoadingScreen, LoadingScreen>> = { home: 'courses', courses: 'home' };

const twinOf = (screen: LoadingScreen): LoadingScreen => TWIN[screen] ?? screen;

/** True when this page is expected to be no more than a small card. */
export const isKnownEmpty = (screen: LoadingScreen): boolean =>
  endedEmpty.get(screen) ?? endedEmpty.get(twinOf(screen)) ?? false;

interface RememberEmptyProps {
  screen: LoadingScreen;
  isEmpty: boolean;
}

/** Put on a page that did load. Its next loading shape then is as small, or as big, as the page. */
export function RememberEmpty({ screen, isEmpty }: RememberEmptyProps): null {
  useEffect(() => {
    if (!isEmpty) {
      endedEmpty.delete(twinOf(screen));
    }
    endedEmpty.set(screen, isEmpty);
  }, [screen, isEmpty]);
  return null;
}
