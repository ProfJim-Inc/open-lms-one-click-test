import type { HTMLAttributes, ReactNode, Ref } from 'react';

export interface PageHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** The page name, drawn as the page heading. */
  title: ReactNode;
  /** One short line under the title. */
  description?: ReactNode;
  /** Above the title, such as `Breadcrumbs`. */
  breadcrumbs?: ReactNode;
  /** Page actions on the right; they wrap under the title when narrow. */
  actions?: ReactNode;
  /** Under the title row, such as `SegmentedTabs`. */
  tabs?: ReactNode;
  /** Heading level of the title. Defaults to 1. */
  headingLevel?: 1 | 2;
  ref?: Ref<HTMLDivElement>;
}
