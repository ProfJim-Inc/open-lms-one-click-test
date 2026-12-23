import type { ReactNode } from 'react';
import type { FileMessages } from './fileRules';

export interface FileDropProps {
  /** Group label above the zone. */
  label: ReactNode;
  /** Controlled selected file (null for none). */
  value?: File | null;
  /** Uncontrolled starting file. */
  defaultValue?: File | null;
  /** Called with an accepted file, or null after Remove. Rejected files never reach it. */
  onChange?: (file: File | null) => void;
  /** Same syntax as the native `accept`: `.png`, `image/*`, `application/pdf`. */
  accept?: string;
  /** Largest accepted size in bytes. */
  maxBytes?: number;
  /** Override the type and size error texts. */
  messages?: Partial<FileMessages>;
  /** Renders a preview of the selected file, for example an image thumbnail. */
  preview?: (file: File) => ReactNode;
  /** Text inside the zone. Defaults to "Drag a file here". */
  dropText?: ReactNode;
  /** Upload button text. Defaults to "Upload". */
  buttonLabel?: string;
  /** Helper text under the zone, for example the accepted types and size. */
  hint?: ReactNode;
  /** Error from outside; a rejected file's message wins. */
  error?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
}
