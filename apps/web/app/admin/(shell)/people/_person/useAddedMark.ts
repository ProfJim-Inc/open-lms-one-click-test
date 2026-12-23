import { useEffect } from 'react';

/** Shown once after adding; the mark then leaves the address so a reload does not repeat it. */
export function useAddedMark(added: boolean): void {
  useEffect(() => {
    if (added) {
      const { pathname } = window.location;
      // Not Next.js's own state: given that, it would keep the old address as the current one.
      window.history.replaceState(null, '', pathname);
    }
  }, [added]);
}
