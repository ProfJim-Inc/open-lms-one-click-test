import { useEffect, useRef, type RefObject } from 'react';

/** Moves focus to what went wrong when the button that was pressed can no longer hold it. */
export function useAlertFocus(problem: object | null): RefObject<HTMLDivElement | null> {
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problem && document.activeElement === document.body) {
      alert.current?.focus();
    }
  }, [problem]);
  return alert;
}
