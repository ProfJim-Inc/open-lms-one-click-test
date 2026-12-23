import type { InputHTMLAttributes, ReactNode, Ref } from 'react';

export interface CheckboxProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'onChange' | 'size'
> {
  /** Called with the new checked state. */
  onChange?: (checked: boolean) => void;
  /** Shows a dash and reports `aria-checked="mixed"`, for a partly selected group. */
  indeterminate?: boolean;
  /** Visible label beside the box; or pass `aria-label`. */
  label?: ReactNode;
  /** Secondary line under the label, read as the description. */
  description?: ReactNode;
  /** Fills its list row: the whole row ticks it, with a hover fill and a tint once ticked. */
  row?: boolean;
  ref?: Ref<HTMLInputElement>;
}
