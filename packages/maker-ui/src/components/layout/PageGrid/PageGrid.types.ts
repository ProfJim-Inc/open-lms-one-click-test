import type { ComponentPropsWithoutRef, ReactNode, Ref } from 'react';

/**
 * stack: the page column (32px gaps, 24 on phone).
 * stats: four stat cards, two below 1080px.
 * split: wide and narrow columns, one below 1180px.
 */
export type PageGridKind = 'stack' | 'stats' | 'split';

/** Elements a page grid can render as. */
export type PageGridElement = 'div' | 'ul' | 'ol' | 'section';

export type PageGridProps<E extends PageGridElement = 'div'> = Omit<
  ComponentPropsWithoutRef<E>,
  'children'
> & {
  kind?: PageGridKind;
  /** Element to render; defaults to `div`. Use `ul` for a list of stat cards. */
  as?: E;
  children: ReactNode;
  /** Typed for the element chosen with `as`. */
  ref?: Ref<HTMLElementTagNameMap[E]>;
};
