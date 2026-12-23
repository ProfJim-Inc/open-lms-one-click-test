import type { HTMLAttributes, ReactNode, Ref } from 'react';

export type SectionCardTone = 'default' | 'danger';

export interface SectionCardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** Section heading; it also names the `section` landmark. */
  title: ReactNode;
  /** One or two lines under the title. */
  description?: ReactNode;
  /** Section actions beside the title; they wrap under it when narrow. */
  actions?: ReactNode;
  /** `danger` marks a danger zone (delete, reset): red edge and heading. */
  tone?: SectionCardTone;
  /** Heading level of the title. Defaults to 2, under the page `h1`. */
  headingLevel?: 2 | 3 | 4;
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
}
