import type { HTMLAttributes, Ref } from 'react';

export interface TruncatedTextProps extends HTMLAttributes<HTMLSpanElement> {
  /** Usually the `ref` from `useTextOverflow`, so a Tooltip can show only when the text is cut. */
  ref?: Ref<HTMLSpanElement>;
}
