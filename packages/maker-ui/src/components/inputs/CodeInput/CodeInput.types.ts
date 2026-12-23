import type { ReactNode } from 'react';

export interface CodeInputProps {
  /** Group label shown above the boxes and used as the group's name. */
  label: ReactNode;
  /** Number of boxes. Defaults to 6. */
  length?: number;
  /** Controlled code. */
  value?: string;
  /** Uncontrolled starting code. */
  defaultValue?: string;
  /** Called with the joined code on every change. */
  onChange?: (code: string) => void;
  /** Called once every box is filled. */
  onComplete?: (code: string) => void;
  /** Characters a box accepts, tested one at a time. Defaults to digits. */
  pattern?: RegExp;
  /** `inputMode` of every box. Defaults to numeric. */
  inputMode?: 'numeric' | 'text';
  /** Error message; every box turns invalid and is described by it. */
  error?: ReactNode;
  /** Helper text under the boxes. */
  hint?: ReactNode;
  /** Disables every box, for example while the code is checked or after too many tries. */
  locked?: boolean;
  /** Locks the boxes and covers them with a spinner, for example while the code is checked. */
  busy?: boolean;
  /** Announced to assistive tech while busy, such as "Checking your code". */
  busyLabel?: string;
  /** Accessible name of box N; defaults to "Digit N of L". */
  boxLabel?: (position: number, length: number) => string;
  /** Focus the first box on mount. */
  autoFocus?: boolean;
  /** Base id; derived ids name the label, hint and error. */
  id?: string;
  className?: string;
}
