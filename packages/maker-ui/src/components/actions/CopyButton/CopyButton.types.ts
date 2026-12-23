import type { ButtonProps } from '../Button/Button.types';

export interface CopyButtonProps extends Omit<ButtonProps, 'onClick' | 'children' | 'startIcon'> {
  /** The text put on the clipboard; a function is read at click time. */
  text: string | (() => string);
  /** The button label. */
  label: string;
  /** Shown (and announced) for a moment after a copy. Defaults to "Copied". */
  copiedLabel?: string;
  /** How long "Copied" shows, in ms. Defaults to 2000. */
  copiedFor?: number;
  onCopied?: () => void;
  /** The clipboard refused or is missing (insecure context, permissions). */
  onError?: (error: unknown) => void;
}
