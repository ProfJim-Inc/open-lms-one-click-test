import type { ElementType, HTMLAttributes, MouseEvent, Ref } from 'react';

export interface BreadcrumbItem {
  /** Visible name; long names truncate and keep the full text as a title. */
  label: string;
  /** Renders a link (through `linkComponent`). */
  href?: string;
  /** Renders a button when there is no `href`; with an `href`, runs on click (client routing). */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** Stable key; defaults to the position. */
  key?: string;
}

export interface BreadcrumbsLabels {
  /** Name of the `nav` landmark. */
  nav: string;
  /** Name of the "…" button that reveals the collapsed crumbs. */
  expand: (hidden: number) => string;
}

export interface BreadcrumbsProps extends HTMLAttributes<HTMLElement> {
  /** The trail, root first; the last item is the current page. */
  items: readonly BreadcrumbItem[];
  /** Longest trail shown whole; longer ones show first, "…", last two. Defaults to 4. */
  maxItems?: number;
  /** Element for crumbs with an `href`, such as a router Link. Defaults to `a`. */
  linkComponent?: ElementType;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<BreadcrumbsLabels>;
  ref?: Ref<HTMLElement>;
}
