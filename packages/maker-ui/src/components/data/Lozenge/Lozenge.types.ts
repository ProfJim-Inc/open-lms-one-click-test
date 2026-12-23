import type { HTMLAttributes, ReactNode, Ref } from 'react';

/** Status tones; each maps to one additive `lozenge` token set. */
export type LozengeTone = 'neutral' | 'info' | 'success' | 'warning' | 'error';

export interface LozengeProps extends HTMLAttributes<HTMLSpanElement> {
  /** Status colour. Defaults to neutral. */
  tone?: LozengeTone;
  /** A small leading dot in the text colour. */
  dot?: boolean;
  /** A leading decorative icon (e.g. a 12px `<CheckIcon size={12} />`); replaces the dot. */
  icon?: ReactNode;
  /** The status word; keep it short. */
  children: ReactNode;
  ref?: Ref<HTMLSpanElement>;
}
