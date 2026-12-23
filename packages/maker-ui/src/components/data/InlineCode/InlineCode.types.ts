import type { HTMLAttributes } from 'react';

export interface InlineCodeProps extends HTMLAttributes<HTMLElement> {
  /** `sm` sits under a name in tables and cards (caption); `md` beside a heading (body small). */
  size?: 'sm' | 'md';
}
