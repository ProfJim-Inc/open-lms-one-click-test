'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, type JSX, type MouseEvent } from 'react';
import { MAIN_ID } from './routes';

const focusMain = (options?: FocusOptions): void =>
  document.getElementById(MAIN_ID)?.focus(options);

/** After a page change, starts keyboard and screen-reader users at the new page's content. */
export function useFocusMainOnNavigate(): void {
  const pathname = usePathname();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current !== pathname) {
      previous.current = pathname;
      // The browser keeps the place in the page, so Back returns to the same row.
      focusMain({ preventScroll: true });
    }
  }, [pathname]);
}

/** The first link of every page. A theme only says how it looks. */
export function SkipLink({ className }: { className?: string }): JSX.Element {
  const skip = (event: MouseEvent): void => {
    event.preventDefault();
    focusMain();
  };
  return (
    <a className={className} href={`#${MAIN_ID}`} onClick={skip}>
      Skip to content
    </a>
  );
}
