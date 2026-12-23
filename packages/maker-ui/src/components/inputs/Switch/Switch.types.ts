import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange' | 'value' | 'role'
> {
  /** Controlled on/off. */
  checked?: boolean;
  /** Uncontrolled starting state. */
  defaultChecked?: boolean;
  /** Called with the new state. */
  onChange?: (checked: boolean) => void;
  /** Visible label beside the switch; or pass `aria-label`. */
  label?: ReactNode;
  /** Secondary line under the label, read as the description. */
  description?: ReactNode;
}
