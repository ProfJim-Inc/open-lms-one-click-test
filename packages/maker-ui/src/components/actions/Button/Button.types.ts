import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';
export type ButtonEdge = 'start' | 'end';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual weight; one primary per view. Defaults to primary. */
  variant?: ButtonVariant;
  /** Height: sm 32, md 40, lg 48. Defaults to md. */
  size?: ButtonSize;
  /**
   * Pending: a spinner replaces the start icon, the label stays, clicks are ignored. The button
   * never gets narrower; it grows only if the spinner and label need more room.
   */
  loading?: boolean;
  /**
   * Shown instead of the label while `loading` ("Creating…" for "Create organisation"). One that
   * fits the idle width keeps the button still; a longer one widens it rather than being cut.
   */
  busyLabel?: ReactNode;
  /** Icon before the label; decorative. */
  startIcon?: ReactNode;
  /** Icon after the label; decorative. */
  endIcon?: ReactNode;
  /** Stretches to the container width. */
  fullWidth?: boolean;
  /**
   * Pulls the button's padding outside its box on one side, so its label lines up with the text
   * beside it (a tertiary "View prompt" under a paragraph). The hover and focus area keep their size.
   */
  edge?: ButtonEdge;
  ref?: Ref<HTMLButtonElement>;
}
