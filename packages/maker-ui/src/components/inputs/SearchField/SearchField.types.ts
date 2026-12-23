import type { InputHTMLAttributes, Ref } from 'react';
import type { FieldSize } from '../../internal';

export interface SearchFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'value' | 'defaultValue' | 'onChange' | 'type' | 'prefix'
> {
  /** Controlled text. Parent re-renders never move the caret. */
  value?: string;
  /** Uncontrolled starting text. */
  defaultValue?: string;
  /** New text; delayed by `debounceMs` while typing, immediate on clear. */
  onChange?: (value: string) => void;
  /** Delay before `onChange` fires while typing. 0 (default) reports every keystroke. */
  debounceMs?: number;
  /** Enter pressed; receives the current text. */
  onSearch?: (value: string) => void;
  /** Called after the clear button or Escape empties the field. */
  onClear?: () => void;
  /** Accessible name of the clear button. Defaults to "Clear search". */
  clearLabel?: string;
  /** Height: sm 40 (default), md 44, lg 48. */
  size?: FieldSize;
  /** Class for the field frame. */
  className?: string;
  ref?: Ref<HTMLInputElement>;
}
