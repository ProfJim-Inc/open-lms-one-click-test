import type { ReactNode, RefObject } from 'react';
import type { OverlayCloseReason } from '../shared/useOverlayLayer';

export type DrawerSide = 'right' | 'left';
export type DrawerWidth = 'sm' | 'md' | 'lg';

export interface DrawerProps {
  open: boolean;
  /** Asked to close by Escape, the scrim or the close button; never called while `busy`. */
  onClose: (reason: OverlayCloseReason) => void;
  title: ReactNode;
  /** Small uppercase line above the title (v14 `.eyebrow`), e.g. "Learn session · 18 Nov · 12:37". */
  eyebrow?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Footer actions; they stay in view while the body scrolls. */
  actions?: ReactNode;
  /** Edge it slides from. Defaults to right. */
  side?: DrawerSide;
  /** Width token: sm 400, md 560 (default, v14 `.drawer`), lg 720; never wider than the screen. */
  width?: DrawerWidth;
  /** false: no scrim, no focus trap, page stays usable; Escape works while focus is inside. */
  modal?: boolean;
  busy?: boolean;
  initialFocus?: RefObject<HTMLElement | null>;
  returnFocus?: RefObject<HTMLElement | null>;
  closeLabel?: string;
  className?: string;
}
