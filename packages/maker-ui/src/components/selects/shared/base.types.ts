import type { ReactNode } from 'react';
import type { SelectSize } from './option.types';

/** Field props every Maker select shares. */
export interface SelectBaseProps {
  /** Trigger id; label, hint, error and listbox ids derive from it. */
  id?: string;
  label?: ReactNode;
  /** Name when there is no visible label. */
  'aria-label'?: string;
  hint?: ReactNode;
  /** Error message; marks the field invalid. */
  error?: ReactNode;
  /** Shown while nothing is chosen. Defaults to "Choose". */
  placeholder?: string;
  disabled?: boolean;
  /** Focusable and announced, but never opens. */
  readOnly?: boolean;
  /** xs 32, sm 40, md 44 (default), lg 48. */
  size?: SelectSize;
  /** Adds a hidden input with this name so plain forms submit the value. */
  name?: string;
  className?: string;
  /** A list filter that is set: the trigger takes the teal filter look (v14 `.sel.on`). */
  active?: boolean;
  /** Runs when the popover opens or closes. */
  onOpenChange?: (open: boolean) => void;
}
