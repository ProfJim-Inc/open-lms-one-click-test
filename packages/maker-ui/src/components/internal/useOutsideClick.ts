import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

export interface OutsideClickOptions {
  active: boolean;
  /** Elements that count as inside (the popup and its trigger). */
  inside: readonly RefObject<HTMLElement | null>[];
  onOutside: (event: PointerEvent) => void;
}

/** Calls `onOutside` when a pointer goes down outside every `inside` element. */
export function useOutsideClick({ active, inside, onOutside }: OutsideClickOptions): void {
  const latest = useRef({ inside, onOutside });
  latest.current = { inside, onOutside };
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null;
      const hit = latest.current.inside.some((ref) => target && ref.current?.contains(target));
      if (!hit) {
        latest.current.onOutside(event);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [active]);
}
