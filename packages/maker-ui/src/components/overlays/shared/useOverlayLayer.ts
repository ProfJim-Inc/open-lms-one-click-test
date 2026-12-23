import type { RefObject } from 'react';
import {
  useEscapeKey,
  useFocusTrap,
  useLayer,
  useReturnFocus,
  useScrollLock,
} from '../../internal';

export type OverlayCloseReason = 'escape' | 'scrim' | 'close';

export interface OverlayLayerOptions {
  open: boolean;
  onClose: (reason: OverlayCloseReason) => void;
  panel: RefObject<HTMLElement | null>;
  /** Close requests are ignored while an action is pending. */
  busy?: boolean;
  /** Modal: scrim, focus trap, scroll lock. Non-modal: focus moves in, Tab can leave. */
  modal?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
  returnFocus?: RefObject<HTMLElement | null>;
}

const focusInside = (panel: RefObject<HTMLElement | null>) => (): boolean =>
  panel.current?.contains(document.activeElement) ?? false;

/** Focus, Escape and scroll behaviour shared by Dialog and Drawer; returns the close request. */
export function useOverlayLayer(
  options: OverlayLayerOptions,
): (reason: OverlayCloseReason) => void {
  const { open, onClose, panel, busy = false, modal = true, initialFocus, returnFocus } = options;
  const isTop = useLayer(open && modal);
  useScrollLock(open && modal);
  useReturnFocus({ active: open, target: returnFocus, onlyFrom: modal ? undefined : panel });
  useFocusTrap({ root: panel, active: open, initialFocus, trap: modal, when: isTop });
  const request = (reason: OverlayCloseReason): void => {
    if (!busy) {
      onClose(reason);
    }
  };
  useEscapeKey({
    active: open,
    when: modal ? isTop : focusInside(panel),
    onEscape: (event) => {
      event.preventDefault();
      request('escape');
    },
  });
  return request;
}
