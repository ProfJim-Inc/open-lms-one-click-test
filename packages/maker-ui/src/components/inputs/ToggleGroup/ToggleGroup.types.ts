import type { HTMLAttributes, ReactNode, Ref } from 'react';

export interface ToggleGroupOption {
  value: string;
  label: ReactNode;
}

export interface ToggleGroupProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onChange' | 'children' | 'aria-label'
> {
  /** What the options choose, such as "Role". */
  'aria-label': string;
  options: readonly ToggleGroupOption[];
  /** The chosen option; one always is. */
  value: string;
  /** Another option was pressed. */
  onChange: (value: string) => void;
  ref?: Ref<HTMLDivElement>;
}
