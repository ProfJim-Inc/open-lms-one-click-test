import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import type { FieldSize } from '../../internal';

export type TextFieldSize = FieldSize;

export interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'prefix'
> {
  /** Visible label, tied to the input. */
  label?: ReactNode;
  /** Helper text under the field, read as the description. */
  hint?: ReactNode;
  /** Error message; when set the field is invalid (`aria-invalid`, red edge, error icon). */
  error?: ReactNode;
  /** Shows `length/maxLength` under the field; needs `maxLength`. */
  showCounter?: boolean;
  /** Text or icon inside the field, before the value. */
  prefix?: ReactNode;
  /** Text or icon inside the field, after the value. */
  suffix?: ReactNode;
  /** Height: sm 40, md 44 (Maker input), lg 48. Defaults to md. */
  size?: TextFieldSize;
  /** Class for the outer wrapper (label + field + messages). */
  className?: string;
  ref?: Ref<HTMLInputElement>;
}
