import type { ReactNode, RefObject } from 'react';
import type { OverlayCloseReason } from '../shared/useOverlayLayer';

export type DialogSize = 'sm' | 'md' | 'lg' | 'xl';
/** `full` to fill in, `sheet` to answer a question. */
export type DialogPhone = 'full' | 'sheet';
export type DialogCloseReason = OverlayCloseReason;

export interface DialogProps {
  open: boolean;
  /** Asked to close by Escape, the scrim or the close button; never called while `busy`. */
  onClose: (reason: DialogCloseReason) => void;
  /** Names the dialog (`aria-labelledby`). */
  title: ReactNode;
  /** Line under the title; describes the dialog (`aria-describedby`). */
  description?: ReactNode;
  children?: ReactNode;
  /** Footer actions, usually a secondary then a primary Button. */
  actions?: ReactNode;
  /** Controls in the header beside the close button, such as a version picker. */
  headerActions?: ReactNode;
  /** Caps the panel's height in px (it still fits the viewport); the body scrolls inside. */
  maxHeight?: number;
  /** Width: sm 400, md 480 (default), lg 720, xl 1100 (side-by-side panes). See `phone` for small screens. */
  size?: DialogSize;
  /**
   * On a phone: `full` (default) takes the whole screen, for a dialog with something to fill in;
   * `sheet` rises from the bottom edge, for one that only asks or tells.
   */
  phone?: DialogPhone;
  /** Hairlines between header, scrolling body and footer (v15 setup dialogs); for long forms. */
  dividers?: boolean;
  /** Pending action: Escape, the scrim and the close button do nothing. */
  busy?: boolean;
  /** Focused on open; defaults to the first field, else the dialog itself. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Focused on close; defaults to the element that had focus when it opened. */
  returnFocus?: RefObject<HTMLElement | null>;
  /** `alertdialog` for confirmations that interrupt. Defaults to `dialog`. */
  role?: 'dialog' | 'alertdialog';
  /** Accessible name of the close button. Defaults to "Close". */
  closeLabel?: string;
  hideClose?: boolean;
  className?: string;
}
