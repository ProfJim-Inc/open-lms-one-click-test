'use client';

import { useEffect, useLayoutEffect } from 'react';

// What holds a person back uses a layout effect: it is in place the moment the page shows that it
// is sending. With `useEffect` a click could slip through just before it.

/** Asks before a reload or a closed tab stops an upload. */
export function useCloseWarning(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);
}

/** Keeps a phone's screen on while sending: with it off, the phone stops the page. */
export function useScreenOn(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) {
      return undefined;
    }
    let held: WakeLockSentinel | null = null;
    let over = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      // Refused on a low battery, for one. The upload goes on without it.
      held = await navigator.wakeLock.request('screen').catch(() => null);
      if (over) {
        void held?.release();
      }
    };
    void hold();
    // The browser lets go by itself whenever the page is hidden.
    document.addEventListener('visibilitychange', hold);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', hold);
      void held?.release();
    };
  }, [active]);
}

const plainClick = (event: MouseEvent): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** Holds back a click on a link that would leave the page, and hands over where it leads. */
export function useHeldLinks(active: boolean, onHeld: (href: string) => void): void {
  useLayoutEffect(() => {
    if (!active) {
      return undefined;
    }
    const hold = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || !plainClick(event)) {
        return;
      }
      const { origin, pathname, search, hash } = new URL(link.href);
      if (origin === window.location.origin && pathname !== window.location.pathname) {
        event.preventDefault();
        event.stopPropagation();
        onHeld(`${pathname}${search}${hash}`);
      }
    };
    document.addEventListener('click', hold, true);
    return () => document.removeEventListener('click', hold, true);
  }, [active, onHeld]);
}

interface Traversal extends Event {
  readonly navigationType: string;
  readonly destination: { url: string };
}

/** Holds back the browser's Back, in browsers that let a page do so, and hands over where it leads. */
export function useHeldBack(active: boolean, onHeld: (href: string) => void): void {
  useLayoutEffect(() => {
    const { navigation } = window as Window & { navigation?: EventTarget };
    if (!active || !navigation) {
      return undefined;
    }
    const hold = (event: Event) => {
      const { navigationType, destination, cancelable } = event as Traversal;
      if (navigationType !== 'traverse' || !cancelable) {
        return;
      }
      event.preventDefault();
      const { pathname, search, hash } = new URL(destination.url);
      onHeld(`${pathname}${search}${hash}`);
    };
    navigation.addEventListener('navigate', hold);
    return () => navigation.removeEventListener('navigate', hold);
  }, [active, onHeld]);
}
