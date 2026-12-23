import type { ReactNode } from 'react';

export interface RadioOption {
  value: string;
  label: ReactNode;
  /** Secondary line under the label, read as the radio's description. */
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps {
  /** Group label; or pass `aria-label`. */
  label?: ReactNode;
  'aria-label'?: string;
  options: readonly RadioOption[];
  /** Controlled selected value. */
  value?: string;
  /** Uncontrolled starting value. */
  defaultValue?: string;
  /** Called with the newly selected value. */
  onChange?: (value: string) => void;
  /** Disables every option. */
  disabled?: boolean;
  /** Layout; arrow keys work in both. Defaults to vertical. */
  orientation?: 'vertical' | 'horizontal';
  /** Helper text under the group. */
  hint?: ReactNode;
  /** Error message under the group. */
  error?: ReactNode;
  id?: string;
  className?: string;
}
