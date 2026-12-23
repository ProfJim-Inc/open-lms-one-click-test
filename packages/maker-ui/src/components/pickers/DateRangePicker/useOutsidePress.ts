import { useEffect } from 'react';
import type { RefObject } from 'react';

export interface OutsidePressOptions {
  panel: RefObject<HTMLElement | null>;
  anchor: HTMLElement | null;
  onOutside: () => void;
  active: boolean;
}

/** Calls `onOutside` for a pointer press outside the panel and its anchor while active. */
export function useOutsidePress({ panel, anchor, onOutside, active }: OutsidePressOptions): void {
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const onPress = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor?.contains(target)) {
        onOutside();
      }
    };
    document.addEventListener('pointerdown', onPress, true);
    return () => document.removeEventListener('pointerdown', onPress, true);
  }, [panel, anchor, onOutside, active]);
}
