import type { ReactNode } from 'react';

export interface ChipInputProps {
  /** Visible label; names the text input and the chip list. */
  label: ReactNode;
  /** Controlled chips. */
  value?: readonly string[];
  /** Uncontrolled starting chips. */
  defaultValue?: readonly string[];
  /** Called with the full chip list after an add or remove. */
  onChange?: (chips: string[]) => void;
  /** Returns an error message for an entry, or null when it is valid. Runs after `normalize`. */
  validate?: (entry: string) => string | null;
  /** Cleans an entry before checks; defaults to trimming. */
  normalize?: (entry: string) => string;
  /** Message for an entry that is already a chip. */
  duplicateMessage?: (entry: string) => string;
  /** Accessible name of a chip's remove button. Defaults to "Remove {chip}". */
  removeLabel?: (chip: string) => string;
  /** Helper text under the field. */
  hint?: ReactNode;
  /** Error from outside (for example "Add at least one"); the inline entry error wins. */
  error?: ReactNode;
  placeholder?: string;
  disabled?: boolean;
  /** Shows the chips without remove buttons and blocks typing. */
  readOnly?: boolean;
  id?: string;
  className?: string;
}
