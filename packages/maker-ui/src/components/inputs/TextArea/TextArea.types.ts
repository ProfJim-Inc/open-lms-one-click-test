import type { ReactNode, Ref, TextareaHTMLAttributes } from 'react';

export type TextAreaResize = 'vertical' | 'none';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Visible label, tied to the textarea. */
  label?: ReactNode;
  /** Helper text under the field, read as the description. */
  hint?: ReactNode;
  /** Error message; when set the field is invalid (`aria-invalid`, red edge, error icon). */
  error?: ReactNode;
  /** Shows `length/maxLength` under the field; needs `maxLength`. */
  showCounter?: boolean;
  /** `vertical` (default) lets the person drag the field taller or shorter; `none` fixes it. */
  resize?: TextAreaResize;
  /** Class for the outer wrapper (label + field + messages). */
  className?: string;
  ref?: Ref<HTMLTextAreaElement>;
}
