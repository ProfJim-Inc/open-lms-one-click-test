import type { HTMLAttributes, ReactNode, Ref } from 'react';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** What is missing, in a few words. */
  title: ReactNode;
  /** One line on why, or what to do next. */
  body?: ReactNode;
  /** Decorative glyph shown in a tile above the title. */
  icon?: ReactNode;
  /** One next step, usually a secondary small `Button`. */
  action?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}
