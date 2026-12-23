import type { ReactNode } from 'react';
import type { DialogPhone, DialogSize } from '../Dialog';

export type ConfirmTone = 'default' | 'danger';

export interface ConfirmDialogProps {
  open: boolean;
  /** Cancel, Escape or the scrim; never called while `loading`. */
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  /** What happens if they confirm; read as the dialog's description. */
  message?: ReactNode;
  /** Verb for the confirm button, such as "Archive school". */
  confirmLabel: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
  /** danger: red confirm button, focus starts on Cancel. Defaults to default. */
  tone?: ConfirmTone;
  /** Confirm is pending: spinner on the confirm button, nothing else closes the dialog. */
  loading?: boolean;
  /** Extra content under the message, such as a "type the name" field. */
  children?: ReactNode;
  /** Defaults to md (v14 confirm width). */
  size?: DialogSize;
  /** On a phone. Defaults to sheet, or full with `children`; pass sheet when they only tell. */
  phone?: DialogPhone;
}
