import { useEffect } from 'react';

let locks = 0;
let saved = { overflow: '', paddingRight: '' };

function lock(): void {
  locks += 1;
  if (locks > 1) {
    return;
  }
  const { style } = document.body;
  saved = { overflow: style.overflow, paddingRight: style.paddingRight };
  // Keep the page from shifting when its scrollbar disappears.
  const gutter = window.innerWidth - document.documentElement.clientWidth;
  style.overflow = 'hidden';
  if (gutter > 0) {
    style.paddingRight = `${gutter}px`;
  }
}

function unlock(): void {
  locks = Math.max(0, locks - 1);
  if (locks === 0) {
    document.body.style.overflow = saved.overflow;
    document.body.style.paddingRight = saved.paddingRight;
  }
}

/** Stops the page behind an overlay from scrolling while `active`; nested locks are counted. */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    lock();
    return unlock;
  }, [active]);
}
