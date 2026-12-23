import type { FocusEvent, MouseEvent, ReactElement, ReactNode } from 'react';

/** Props the Tooltip adds to its child; the child's own handlers still run. */
export interface TooltipChildProps {
  'aria-describedby'?: string;
  onMouseEnter?: (event: MouseEvent<HTMLElement>) => void;
  onMouseLeave?: (event: MouseEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
}

export type TooltipPlacement = 'top' | 'bottom';

export interface TooltipProps {
  /** Short supplementary text; never the only place this information lives. */
  title: ReactNode;
  /** One focusable element, such as an IconButton; it keeps its own accessible name. */
  children: ReactElement<TooltipChildProps>;
  /** Preferred side; flips when there is no room. Defaults to bottom (v14). */
  placement?: TooltipPlacement;
  /** Hover delay in ms. Defaults to the Maker tooltip delay (400). Focus shows at once. */
  delay?: number;
  /** Renders the child alone. */
  disabled?: boolean;
}
